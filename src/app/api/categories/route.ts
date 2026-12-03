import { NextResponse } from 'next/server';
import { createSupabaseForRequest } from '@/lib/supabase/server';

export async function GET(req: Request) {
  try {
    const { supabase } = await createSupabaseForRequest(req);
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, slug, description, image_url, display_order, is_active')
      .eq('is_active', true)
      .order('display_order', { ascending: true });

    if (error) {
      return NextResponse.json([], { status: 200 });
    }
    return NextResponse.json(data || []);
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}
