import { api } from '$lib/services/apiClient';

const buildLink = (code, sig) =>
	`fuse360print://print?code=${encodeURIComponent(code)}&sig=${encodeURIComponent(sig)}`;

// Issues a short-lived, single-use print job code for the given document and
// returns the fuse360print:// link the browser should open to hand it to the
// till's local helper, plus the job id used to ask the server whether the
// helper actually claimed it (see printDispatch.js).
export async function issueHelperPrintJob(payload) {
	const { code, sig, jobId } = await api.print.createJob(payload);
	return { link: buildLink(code, sig), jobId };
}

// Link-only form, used by the /test1 harness.
export async function createPrintJob(payload) {
	const { link } = await issueHelperPrintJob(payload);
	return link;
}

export const getPrintJobStatus = (body, options) => api.print.jobStatus(body, options);

export const cancelPrintJob = (body, options) => api.print.jobCancel(body, options);
