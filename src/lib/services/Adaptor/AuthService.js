import { supabase } from "$lib/supabaseClient";

/**
 * AUTH ADAPTER
 * Central point for all auth operations.
 * Swap the implementation inside each function without changing callers.
 * 
 * Current implementation: Supabase
 * Future: Java backend / any other provider
 */

export async function getSession() {
    const { data: { session } } = await supabase.auth.getSession()
    return session
}

export async function getAuthUser() {
    const { data: { user } } = await supabase.auth.getUser()
    return user
}

export async function getUserId() {
    const user = await getAuthUser()
    return user?.id ?? null
}

export async function getUserEmail() {
    const user = await getAuthUser()
    return user?.email ?? null
}

export async function getUserName() {
    const profile = await getUserProfile()
    return (
        profile?.full_name ??
        profile?.display_name ??
        profile?.email?.split('@')[0] ??
        'User'
    )
}

export async function getUserProfile() {
    const user = await getAuthUser()
    if (!user) return null

    // Runs in the browser: named columns only, so pin_hash never comes back.
    const { data } = await supabase
        .from('users')
        .select('id, email, full_name, display_name')
        .eq('id', user.id)
        .single()

    return data ?? null
}


export async function getCurrentUser() {
    const user = await getAuthUser()
    if (!user) return null

    const { data: profile } = await supabase
        .from('users')
        .select('full_name, display_name, avatar_url, phone, status, selected_business_id')
        .eq('id', user.id)
        .single()

    return {
        id: user.id,
        uid: user.id,
        email: user.email,
        full_name: profile?.full_name ?? null,
        displayName: profile?.display_name ?? null,
        first_name: profile?.full_name?.split(' ')[0] ?? null,
        avatar_url: profile?.avatar_url ?? null,
        phone: profile?.phone ?? null,
        status: profile?.status ?? null,
        selected_business_id: profile?.selected_business_id ?? null,
        _auth: user,
        _profile: profile
    }
}

export async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) return { success: false, error: error.message }
    return { success: true }
}
