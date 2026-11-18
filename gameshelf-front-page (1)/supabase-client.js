import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase_url = 'SUPABASE_URL'
const supabase_key = 'SUPABASE_KEY'
export const supabase = createClient(
    supabase_url,
    supabase_key
)