"use client";

import React from 'react';
import { FaArrowRight } from 'react-icons/fa';

interface Categoria {
  id: string;
  label: string;
  imagen: string;
  descripcion: string;
  count: number;
}

interface PortadaCategoriasProps {
  categorias: Categoria[];
  onClickCategoria: (id: string) => void;
}

export default function PortadaCategorias({ categorias, onClickCategoria }: PortadaCategoriasProps) {
  if (categorias.length === 0) return null;

  return (
    <>
      <style>{`
        .cat-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 24px;
        }
        .cat-card {
          position: relative;
          display: block;
          width: 100%;
          height: 320px;
          overflow: hidden;
          cursor: pointer;
          border: 2px solid transparent;
          border-radius: 22px;
          padding: 0;
          text-align: left;
          background-size: cover;
          background-position: center;
          box-shadow: 0 8px 24px -6px rgba(0, 0, 0, 0.18);
          transition: transform 0.35s ease, box-shadow 0.35s ease, border-color 0.35s ease;
        }
        .cat-card::before {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(180deg, rgba(0, 0, 0, 0.42) 0%, rgba(0, 0, 0, 0.55) 35%, rgba(0, 0, 0, 0.92) 100%);
          z-index: 1;
          transition: background 0.35s ease;
        }
        .cat-card > * { position: relative; z-index: 2; }
        .cat-card:hover,
        .cat-card:focus-visible {
          transform: translateY(-6px);
          border-color: #000000;
          box-shadow: 0 20px 45px -12px rgba(217, 119, 6, 0.4);
          outline: none;
        }
        .cat-card:hover::before {
          background: linear-gradient(180deg, rgba(0, 0, 0, 0.34) 0%, rgba(0, 0, 0, 0.5) 35%, rgba(0, 0, 0, 0.95) 100%);
        }
        .cat-card .cat-titulo {
          text-shadow: 0 2px 12px rgba(0, 0, 0, 0.85), 0 1px 3px rgba(0, 0, 0, 0.9);
        }
        .cat-arrow {
          transition: transform 0.35s ease;
        }
        .cat-card:hover .cat-arrow {
          transform: translateX(5px);
        }
        @media (max-width: 700px) {
          .cat-grid { grid-template-columns: 1fr; gap: 16px; }
          .cat-card { height: 210px; border-radius: 18px; }
        }
      `}</style>

      <section style={{ padding: '0 clamp(16px, 1.6vw, 24px) 70px', margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '38px' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: '8px',
            backgroundColor: '#fffbeb', color: '#92400e', border: '1px solid #fcd34d',
            borderRadius: '999px', padding: '9px 18px', fontSize: '0.78rem',
            fontWeight: '900', letterSpacing: '0.12em', textTransform: 'uppercase'
          }}>
            Distribuidor Oficial en Mendoza
          </div>
          <h2 style={{ fontSize: 'clamp(2rem, 4vw, 3rem)', color: '#111827', fontWeight: '900', margin: '18px 0 10px' }}>
            Explorá nuestras categorías
          </h2>
          <p style={{ maxWidth: '650px', margin: '0 auto', color: '#6b7280', fontSize: '1rem', lineHeight: 1.6 }}>
            Encontrá productos seleccionados de Librería Antártida, todos disponibles en nuestro catálogo.
          </p>
        </div>

        <div className="cat-grid">
          {categorias.map((categoria) => {
            return (
              <button
                key={categoria.id}
                type="button"
                className="cat-card"
                aria-label={`Ver categoría ${categoria.label} con ${categoria.count} productos`}
                onClick={() => onClickCategoria(categoria.id)}
                style={{ backgroundImage: `url("${categoria.imagen}")` }}
              >
                <div style={{
                  position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
                  justifyContent: 'flex-end', padding: '28px', color: '#ffffff'
                }}>
                  <span style={{
                    color: '#fbbf24', fontSize: '0.74rem', fontWeight: '900',
                    letterSpacing: '0.12em', textTransform: 'uppercase', marginTop: '16px'
                  }}>
                    {categoria.descripcion}
                  </span>

                  <h3 className="cat-titulo" style={{ margin: '7px 0 8px', fontSize: 'clamp(1.5rem, 3vw, 2.1rem)', fontWeight: '900', lineHeight: 1.1 }}>
                    {categoria.label}
                  </h3>

                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'rgba(255,255,255,0.92)', fontSize: '0.88rem', fontWeight: '700', textShadow: '0 1px 6px rgba(0,0,0,0.8)' }}>
                    {categoria.count} {categoria.count === 1 ? 'producto' : 'productos'}
                    <FaArrowRight className="cat-arrow" size={13} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
}