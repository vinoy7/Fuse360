import { supabase } from "$lib/supabaseClient";


export async function fetchAutomationRules(businessId, automationType) {
    const { data, error } = await supabase
        .from('automation_rules')
        .select('*')
        .eq('businessid', businessId)
        .eq('automation_type', automationType)
        .eq('is_active', true);

    if (error || !data) return [];
    return data;
}