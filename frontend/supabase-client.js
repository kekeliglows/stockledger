import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://vsfcrqntjhpyigpxfzvv.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ZN-VMLRJPzlLlqpRbhBdVQ_PGndlLan';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
    },
});

export async function getAuthenticatedUser() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session?.user || null;
}
