import { browser } from '$app/environment';
import { supabase } from '$lib/supabaseClient';
import { getUserId } from './Adaptor/AuthService';
import { api } from '$lib/services/apiClient';


export const fetchBusinessAccounts = async (businessIds) => {
    if (!businessIds || businessIds.length === 0) return [];

    try {
        const { data, error } = await supabase
            .from('businesses')
            .select('*')
            .in('id', businessIds);

        if (error) throw error;
        return data || [];
    } catch (error) {
        console.error('Error fetching business accounts:', error);
        return [];
    }
};

export const getBusinessUserDetailById = async (userId) => {
    if (!userId) return null;

    try {
        const { data, error } = await supabase
            .from('users')
            .select('id, email, full_name, display_name, avatar_url')
            .eq('id', userId)
            .single();

        if (error) throw error;
        return data;
    } catch (error) {
        console.error('Error fetching user:', error);
        return null;
    }
};

export const fetchUserBusinesses = async () => {
    try {
        const userId = await getUserId()
        if (!userId) return null;

        const { data, error } = await supabase
            .from('business_members')
            .select('*, businesses(*)')
            .eq('user_id', userId)
            // .eq('status', 'active');

        if (error) throw error;
        return {
            fuse360Enabled: true,
            selectedFuse360Business: data?.[0]?.business_id ?? null,
            businesses: data || []
        };
    } catch (error) {
        console.error('Error fetching user businesses:', error);
        return null;
    }
};



export const verifyPinAuth = async (pin, transactionType, businessId) => {
	if (!browser) return null;

	if (!pin || pin.length !== 4) {
		console.error('Invalid PIN format');
		return false;
	}

	try {
        const data = await api.pin.verify({ pin, type: transactionType, businessId });

        return { data }
    } catch (error) {
        // A wrong, exhausted or unset PIN comes back as a 4xx with
        // { error, attemptsLeft, exhausted }; hand it back as data so callers
        // can show "Incorrect PIN. N attempts remaining." instead of a generic error.
        if (error.status >= 400 && error.status < 500 && error.status !== 401 && error.data) {
            return { data: error.data }
        }
        console.error('Error verifying PIN:', error)
        throw error
    }
};
export const verifyResetPinOtp = async (enteredOtp) => {
    if (!browser) return null
    try {
        return await api.pin.resetVerifyOtp({ otp: enteredOtp });
    } catch (error) {
        console.error('verifyResetPinOtp failed:', error)
        return { success: false, error: error.message }
    }
}

export const startResetPin = async () => {
    if (!browser) return null
    try {
        return await api.pin.resetStart();
    } catch (error) {
        console.error('startResetPin failed:', error)
        return { success: false, error: error.message }
    }
}

export async function sendResetPasswordOtp(phone) {
    if (!browser) return null
    try {
        return await api.password.resetStart();
    } catch (error) {
        console.error('sendResetPasswordOtp failed:', error)
        return { success: false, error: error.message }
    }
}

export const verifyResetPasswordOtp = async (resetCode) => {
    if (!browser) return null
    if (!resetCode || !resetCode.trim()) return { success: false, error: 'OTP is required' }

    try {
        const data = await api.password.resetVerifyOtp({ resetCode: resetCode.trim() });
		console.log(data);
        return data;
    } catch (error) {
        console.error('verifyResetPasswordOtp failed:', error)
        return { success: false, error: error.message }
    }
}

export const resetPassword = async (resetToken, newPassword) => {
    if (!browser) return null
    if (!newPassword || !resetToken) return { success: false, error: 'Missing required fields' }

    try {
        return await api.password.reset({ resetToken, newPassword });
    } catch (error) {
        console.error('resetPassword failed:', error)
        return { success: false, error: error.message }
    }
}

export const resetPin = async (resetToken, newPin) => {
    if (!browser) return null
    try {
        return await api.pin.reset({ resetToken, newPin });
    } catch (error) {
        console.error('resetPin failed:', error)
        return { success: false, error: error.message }
    }
}

// The server checks active membership and records the selection in one step.
export const switchSelectedBusiness = async (businessId) => {
    try {
        await api.business.switch({ businessId })
        return true
    } catch (error) {
        console.error('Error switching selected business:', error)
        return false
    }
}

// legal-document-functions

export const getUserIPAddress = async () => {
	try {
		const response = await fetch('https://api.ipify.org?format=json');
		const data = await response.json();
		return data.ip;
	} catch (error) {
		console.error('Error getting IP address:', error);
		const wrappedError = new Error('getUserIPAddress failed');
		wrappedError.original = error;
		Sentry.captureException(wrappedError, {
			tags: { function: 'getUserIPAddress' },
			extra: {
				originalMessage: error?.message,
				apiUrl: 'https://api.ipify.org?format=json'
			}
		});
		await Sentry.flush(2000);
		return 'unknown';
	}
};
