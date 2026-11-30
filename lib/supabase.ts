import { createClient } from '@supabase/supabase-js';

/**
 * Cliente unico de Supabase para la pagina web.
 *
 * Lee las variables de entorno y trae los valores por defecto para que el
 * proyecto funcione apenas se clone el repo (sin tener que configurar nada).
 * Si preferís usar variables, copiá .env.example a .env.local.
 */
const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || '';

const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Faltan las variables de Supabase. Copiá .env.example a .env.local y completá ' +
      'NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.'
  );
}

// Inicialización del cliente de Supabase
export const supabase = createClient(supabaseUrl, supabaseAnonKey);