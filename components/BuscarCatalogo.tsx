"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FaSearch, FaArrowRight } from 'react-icons/fa';

// =============================================================================
// Buscador del navbar (solo escritorio)
// -----------------------------------------------------------------------------
// Filtra sobre los productos que la web YA tiene cargados en memoria: no hace
// ninguna consulta extra a Supabase, así que responde al instante.
//
//  · Escribe  → resultados relacionados
//  · Enter / clic → abre el detalle del producto
//  · "Ver todos" → lleva al catálogo con la búsqueda ya aplicada
//  · ↑ ↓ Enter Esc → navegación por teclado
// =============================================================================

interface ProductoBuscable {
  id: number | string;
  nombre: string;
  precio?: number;
  img?: string;
  categoria?: string;
  variedades?: unknown[];
  sin_stock?: boolean;
}

interface BuscarCatalogoProps {
  productos: ProductoBuscable[];
  onElegirProducto: (producto: ProductoBuscable) => void;
  onVerTodos: (termino: string) => void;
  /**
   * Señal de apertura remota (solo la lupa móvil del navbar). Cada vez que el
   * número cambia, el buscador se abre y enfoca su input. En escritorio no se
   * usa: ahí el cuadro ya está siempre visible.
   */
  senalApertura?: number;
  /**
   * Avisa al navbar cada vez que cambia el estado abierto/cerrado. En móvil lo
   * usamos para volver a mostrar la lupa, el logo y el nombre cuando se cierra.
   */
  onEstadoCambio?: (abierto: boolean) => void;
}

const MAX_RESULTADOS = 8;
const normalizar = (texto: string) =>
  String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export default function BuscarCatalogo({
  productos, onElegirProducto, onVerTodos, senalApertura, onEstadoCambio
}: BuscarCatalogoProps) {
  const [abierto, setAbierto] = useState(false);
  const [termino, setTermino] = useState('');
  const [resaltado, setResaltado] = useState(0);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Ref del callback de estado: evita que el effect de abajo se repita en cada
  // render si el padre pasa una función inline.
  const onEstadoCambioRef = useRef(onEstadoCambio);
  onEstadoCambioRef.current = onEstadoCambio;

  // Todos los productos que coinciden con lo escrito.
  const coincidencias = useMemo(() => {
    const q = normalizar(termino.trim());
    if (q.length < 2) return [];
    return (productos || [])
      .filter((p) => {
        const nombre = normalizar(p.nombre);
        if (nombre.includes(q)) return true;
        // También busca por categoría y por código dentro del nombre.
        return normalizar(p.categoria || '').includes(q);
      })
      .sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es', { sensitivity: 'base' }));
  }, [termino, productos]);

  const resultados = useMemo(() => {
    if (termino.trim().length < 2) return [];
    if (coincidencias.length === 0) return [];
    return coincidencias.slice(0, MAX_RESULTADOS);
  }, [coincidencias, termino]);

  // Reinicia el resaltado cuando cambian los resultados.
  useEffect(() => { setResaltado(0); }, [termino]);

  // Apertura remota desde la lupa móvil: cada vez que el navbar incrementa la
  // señal, enfocamos el input y abrimos el panel. En escritorio no se usa.
  useEffect(() => {
    if (!senalApertura) return;
    inputRef.current?.focus();
    setAbierto(true);
  }, [senalApertura]);

  // Avisa al navbar cuando cambia abierto/cerrado (para la lupa móvil).
  useEffect(() => {
    onEstadoCambioRef.current?.(abierto);
  }, [abierto]);

  // Cierra al hacer clic fuera del buscador.
  useEffect(() => {
    if (!abierto) return;
    const alClicarFuera = (e: MouseEvent) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    };
    document.addEventListener('mousedown', alClicarFuera);
    return () => document.removeEventListener('mousedown', alClicarFuera);
  }, [abierto]);

  // Atajo global: "/" enfoca el buscador.
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const esCampo = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '');
      if (e.key === '/' && !esCampo) {
        e.preventDefault();
        inputRef.current?.focus();
        setAbierto(true);
      }
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, []);

  const elegir = (producto: ProductoBuscable) => {
    onElegirProducto(producto);
    setAbierto(false);
    setTermino('');
    inputRef.current?.blur();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setAbierto(false);
      inputRef.current?.blur();
      return;
    }
    if (resultados.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setResaltado((i) => Math.min(i + 1, resultados.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setResaltado((i) => Math.max(i - 1, 0)); }
    if (e.key === 'Enter') {
      e.preventDefault();
      // Si hay resultados se abre el primero; si no, se va al catálogo.
      if (resultados[resaltado]) elegir(resultados[resaltado]);
      else if (termino.trim().length >= 2) { onVerTodos(termino.trim()); setAbierto(false); }
    }
  };

  const hayConsulta = termino.trim().length >= 2;
  const mostrarPanel = abierto && hayConsulta;

  return (
    <div ref={contenedorRef} className="buscador-nav" style={{ position: 'relative', flex: '0 1 360px', maxWidth: 360 }}>
      <style>{`
        .buscador-nav { display: none; }
        @media (min-width: 901px) { .buscador-nav { display: block; } }
        /* El buscador vive fuera de la barra negra (flota junto a la píldora),
           así que necesita su propio fondo oscuro o queda invisible sobre las
           zonas claras de la portada. Mismo cristal que la píldora. */
        .busc-campo {
          display: flex; align-items: center; gap: 9px;
          background: #f3f4f6;
          border: 1px solid #e5e7eb;
          border-radius: 999px;
          padding: 0 16px;
          height: 44px;
          transition: background-color 0.2s ease, border-color 0.2s ease;
        }
        .busc-campo:focus-within {
          background: #e5e7eb;
          border-color: #2563eb;
        }
        .busc-campo input {
          flex: 1; min-width: 0; background: transparent; border: none; outline: none;
          color: #151515; font-size: 0.88rem; font-family: inherit;
        }
        .busc-campo input::placeholder { color: #9ca3af; }
        .busc-panel {
          position: absolute; top: calc(100% + 10px); left: 0; right: 0;
          background: #ffffff;
          border-radius: 16px;
          box-shadow: 0 24px 60px -12px rgba(0,0,0,0.45);
          border: 1px solid #e5e7eb;
          overflow: hidden;
          z-index: 200;
        }
        .busc-item {
          display: flex; align-items: center; gap: 11px; width: 100%; text-align: left;
          padding: 9px 12px; border: none; background: transparent; cursor: pointer;
          transition: background-color 0.15s ease;
        }
        .busc-item:hover, .busc-item.activo { background: #f8fafc; }
        .busc-item img {
          width: 42px; height: 42px; border-radius: 9px; object-fit: cover; flex-shrink: 0;
          background: #f1f5f9;
        }
      `}</style>

      <div className="busc-campo">
        <FaSearch size={15} color="#9ca3af" />
        <input
          ref={inputRef}
          type="text"
          value={termino}
          placeholder="¿Qué estás buscando?"
          aria-label="Buscar productos"
          onChange={(e) => { setTermino(e.target.value); setAbierto(true); }}
          onFocus={() => setAbierto(true)}
          onKeyDown={onKeyDown}
        />
        {!termino && (
          <kbd style={{
            fontSize: '0.65rem', color: 'rgba(255,255,255,0.5)', border: '1px solid rgba(255,255,255,0.2)',
            borderRadius: 5, padding: '1px 5px', fontFamily: 'inherit', flexShrink: 0
          }}>/</kbd>
        )}
      </div>

      {mostrarPanel && (
        <div className="busc-panel">
          {resultados.length === 0 ? (
            <div style={{ padding: '22px 16px', textAlign: 'center', color: '#6b7280', fontSize: '0.85rem' }}>
              No encontramos “{termino.trim()}”
            </div>
          ) : (
            <>
              <div style={{
                maxHeight: '52vh', overflowY: 'auto',
                padding: '6px 0'
              }}>
                {resultados.map((p, i) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`busc-item ${i === resaltado ? 'activo' : ''}`}
                    onClick={() => elegir(p)}
                    onMouseEnter={() => setResaltado(i)}
                  >
                    {p.img
                      ? <img src={p.img} alt="" loading="lazy" />
                      : <span style={{
                          width: 42, height: 42, borderRadius: 9, background: '#f1f5f9', flexShrink: 0,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem'
                        }}>📦</span>}

                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{
                        display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#111827',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
                      }}>
                        {p.nombre}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.72rem', color: '#6b7280', marginTop: 2 }}>
                        {p.sin_stock ? (
                          <span style={{ color: '#dc2626', fontWeight: 700 }}>Sin stock</span>
                        ) : (
                          <span style={{ fontWeight: 700, color: '#111827' }}>
                            ${Number(p.precio || 0).toLocaleString('es-AR')}
                          </span>
                        )}
                        {(p.variedades?.length || 0) > 0 && <span>· {p.variedades!.length} variedades</span>}
                      </span>
                    </span>
                  </button>
                ))}
              </div>

              {coincidencias.length > resultados.length && (
                <button
                  type="button"
                  onClick={() => { onVerTodos(termino.trim()); setAbierto(false); }}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    padding: '12px', border: 'none', borderTop: '1px solid #e5e7eb',
                    background: '#f8fafc', color: '#111827', fontWeight: 700, fontSize: '0.83rem',
                    cursor: 'pointer', fontFamily: 'inherit'
                  }}
                >
                  Ver todos los resultados ({coincidencias.length})
                  <FaArrowRight size={13} />
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}