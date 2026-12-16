import { get } from 'svelte/store';
import { issueHelperPrintJob, getPrintJobStatus, cancelPrintJob } from '$lib/services/printService';
import { businessSettings } from '$lib/stores/globalStore';
import { PRINTER_TYPES } from '$lib/utils/constants/businessSettings.js';

const HELPER_DEADLINE_MS = 5000;
const POLL_INTERVAL_MS = 400;
const REQUEST_TIMEOUT_MS = 3000;

const ABSENT_TTL_MS = 6 * 60 * 60 * 1000;
const HINT_KEY = 'fuse360.printHelper';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const withTimeout = () => ({
	signal:
		typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
			? AbortSignal.timeout(REQUEST_TIMEOUT_MS)
			: undefined
});

function readHint() {
	try {
		const hint = JSON.parse(localStorage.getItem(HINT_KEY) ?? 'null');
		return hint && (hint.state === 'present' || hint.state === 'absent') ? hint : null;
	} catch {
		return null;
	}
}

function writeHint(state) {
	try {
		localStorage.setItem(HINT_KEY, JSON.stringify({ state, at: Date.now() }));
	} catch {
		// Storage unavailable (private mode, quota): detection still works, just unremembered.
	}
}

// Resolves true when the helper printed the document, false when the caller
// should run its existing browser print. Never throws: any failure before the
// helper claims the job (including a payload that can't be built) also
// resolves false, so Print always works. buildPayload is a function so that
// failure is caught here rather than aborting the caller's print.
export async function printWithHelper({ documentType, businessId, orderId, buildPayload }) {
	if (typeof window === 'undefined' || !businessId) return false;
	if (get(businessSettings).printer_type !== PRINTER_TYPES.DOT_MATRIX) return false;

	const hint = readHint();
	if (hint?.state === 'absent' && Date.now() - hint.at < ABSENT_TTL_MS) return false;

	let job;
	try {
		job = await issueHelperPrintJob({ businessId, documentType, orderId, ...buildPayload() });
	} catch (error) {
		console.error('Print helper: could not issue a job, using browser print', error);
		return false;
	}

	try {
		window.location.href = job.link;
	} catch (error) {
		console.error('Print helper: could not launch the helper link, using browser print', error);
		await cancelQuietly(businessId, job.jobId);
		return false;
	}

	const deadline = Date.now() + HELPER_DEADLINE_MS;
	while (Date.now() < deadline) {
		await sleep(POLL_INTERVAL_MS);
		try {
			const status = await getPrintJobStatus({ businessId, jobId: job.jobId }, withTimeout());
			if (status.consumed) {
				writeHint('present');
				return true;
			}
		} catch {
			// A dropped poll isn't a verdict; keep trying until the deadline.
		}
	}

	try {
		const { cancelled } = await cancelPrintJob({ businessId, jobId: job.jobId }, withTimeout());
		if (!cancelled) {
			// The helper claimed it in the last moment: it printed.
			writeHint('present');
			return true;
		}
	} catch (error) {
		// Can't tell whether the helper will still claim it. Falling back
		// could double-print, but printing nothing is worse, and if this call
		// failed the helper's own fetch is most likely failing too.
		console.error('Print helper: could not cancel the job, using browser print', error);
		return false;
	}

	writeHint('absent');
	return false;
}

async function cancelQuietly(businessId, jobId) {
	try {
		await cancelPrintJob({ businessId, jobId }, withTimeout());
	} catch {
		// The job just expires unused in two minutes.
	}
}
