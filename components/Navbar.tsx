"use client";
import React, { useState } from 'react';
import { FaShoppingCart, FaSearch, FaBars, FaTimes, FaMapMarkerAlt } from 'react-icons/fa';
import BuscarCatalogo from './BuscarCatalogo';

type Vista = 'inicio' | 'catalogo' | 'nosotros' | 'contacto';

interface NavbarProps {
  vista: string;
  setVista: (vista: Vista) => void;
  cantidadTotal: number;
  setMostrarCarrito: (mostrar: boolean) => void;
  azulModerno: string;
  productos?: any[];
  onElegirProducto?: (producto: any) => void;
  onVerTodos?: (termino: string) => void;
}

export default function Navbar({
  vista, setVista, cantidadTotal, setMostrarCarrito,
  productos = [], onElegirProducto, onVerTodos
}: NavbarProps) {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [senalApertura, setSenalApertura] = useState(0);

  const irAlInicio = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    setVista('inicio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const abrirBusqueda = () => {
    setSenalApertura((n) => n + 1);
    setBuscando(true);
  };

  return (
    <header style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 100,
      backgroundColor: '#ffffff',
      borderBottom: '1px solid #e5e7eb',
      boxShadow: '0 2px 8px rgba(0,0,0,0.06)'
    }}>
      {/* Fila superior: nombre + subtítulo (izq) | buscador gris claro + carrito (der) */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 24px',
        gap: '24px',
        maxWidth: '1400px',
        margin: '0 auto',
        width: '100%'
      }}>
        {/* Izquierda: menú sandwich + logo + nombre + subtítulo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: '0 0 auto' }}>
          {/* Menú sandwich */}
          <button
            onClick={() => setMenuAbierto(!menuAbierto)}
            aria-label="Abrir menú"
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.3rem', color: '#151515', padding: '4px 8px' }}
          >
            {menuAbierto ? <FaTimes /> : <FaBars />}
          </button>

          {/* Logo pequeño */}
          <img
            src="/logo-antartida.png"
            alt="Librería Antártida"
            onClick={irAlInicio}
            style={{
              height: 36,
              width: 'auto',
              cursor: 'pointer',
              objectFit: 'contain'
            }}
          />

          {/* Nombre + subtítulo */}
          <div onClick={irAlInicio} style={{ cursor: 'pointer' }}>
            <h1 style={{
              fontFamily: '"Arial Black", Arial, sans-serif',
              fontSize: '1.4rem',
              fontWeight: 900,
              color: '#151515',
              margin: 0,
              lineHeight: 1.1,
              letterSpacing: '-0.01em'
            }}>
              Librería Antártida
            </h1>
            <p style={{
              fontSize: '0.75rem',
              color: '#6b7280',
              margin: 0,
              lineHeight: 1.2
            }}>
              Mayorista y minorista de librería en Mendoza
            </p>
          </div>
        </div>

        {/* Centro: buscador gris claro */}
        <div style={{ flex: 1, maxWidth: 400, margin: '0 16px' }}>
          {onElegirProducto && onVerTodos && (
            <BuscarCatalogo
              productos={productos}
              onElegirProducto={onElegirProducto}
              onVerTodos={onVerTodos}
              senalApertura={senalApertura}
              onEstadoCambio={setBuscando}
            />
          )}
        </div>

        {/* Derecha: carrito */}
        <button
          onClick={() => setMostrarCarrito(true)}
          aria-label="Abrir carrito"
          style={{ background: 'none', border: 'none', cursor: 'pointer', position: 'relative', fontSize: '1.2rem', color: '#151515', padding: '4px 8px' }}
        >
          <FaShoppingCart />
          {cantidadTotal > 0 && (
            <span style={{
              position: 'absolute', top: -4, right: -6, backgroundColor: '#2563eb', color: '#fff',
              borderRadius: '50%', width: 16, height: 16, fontSize: '0.6rem', display: 'flex',
              alignItems: 'center', justifyContent: 'center', fontWeight: 700,
            }}>
              {cantidadTotal}
            </span>
          )}
        </button>
      </div>

      {/* Menú desplegable */}
      {menuAbierto && (
        <nav style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          right: 0,
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e5e7eb',
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          zIndex: 99,
          padding: '12px 16px',
        }}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              { label: 'Inicio', id: 'inicio' },
              { label: 'Tienda', id: 'catalogo' },
              { label: 'Nosotros', id: 'nosotros' },
              { label: 'Contacto', id: 'contacto' },
            ].map((item) => (
              <li key={item.id}>
                <button
                  onClick={() => { setVista(item.id as any); setMenuAbierto(false); }}
                  style={{
                    width: '100%', textAlign: 'left', padding: '10px 12px', border: 'none',
                    background: vista === item.id ? '#f3f4f6' : 'transparent',
                    borderRadius: 8, cursor: 'pointer', fontSize: '1rem', fontWeight: 600, color: '#151515',
                  }}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #e5e7eb', fontSize: '0.8rem', color: '#646464' }}>
            <p style={{ margin: 0 }}>Pasaje San Martin - Av. San Martin 1136 Local 48, Mendoza.</p>
          </div>
        </nav>
      )}
    </header>
  );
}
