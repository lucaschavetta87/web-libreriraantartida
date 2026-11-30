"use client";
import React from 'react';
import { FaShieldAlt, FaTruck, FaStore } from 'react-icons/fa';

interface NosotrosProps {
  azulModerno: string;
}

export default function NosotrosView({ azulModerno }: NosotrosProps) {
  return (
    <div style={{ padding: '60px clamp(16px, 1.6vw, 24px)', margin: '0 auto', color: '#1f2937' }}>
      <h1 style={{ fontSize: '2.5rem', fontWeight: 900, marginBottom: '20px', textAlign: 'center' }}>
        Sobre <span style={{ color: azulModerno }}>Nosotros</span>
      </h1>
      
      <p style={{ fontSize: '1.1rem', lineHeight: 1.7, color: '#4b5563', textAlign: 'center', marginBottom: '40px' }}>
        Somos Librería Antártida, una librería en Mendoza especializada en la venta mayorista y minorista de productos de librería, aromaterapia, sahumerios y artículos de bazar de primera calidad.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '30px', marginTop: '40px' }}>
        <div style={{ backgroundColor: '#f9fafb', padding: '30px', borderRadius: '20px', border: '1px solid #e5e7eb', textAlign: 'center' }}>
          <FaStore size={35} color={azulModerno} style={{ marginBottom: '15px' }} />
          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '10px' }}>Nuestra Trayectoria</h3>
          <p style={{ color: '#6b7280', fontSize: '0.95rem' }}>Años abasteciendo a comercios, revendedores y feriantes en toda la región de Cuyo y el país.</p>
        </div>

        <div style={{ backgroundColor: '#f9fafb', padding: '30px', borderRadius: '20px', border: '1px solid #e5e7eb', textAlign: 'center' }}>
          <FaShieldAlt size={35} color={azulModerno} style={{ marginBottom: '15px' }} />
          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '10px' }}>Compromiso y Calidad</h3>
          <p style={{ color: '#6b7280', fontSize: '0.95rem' }}>Seleccionamos rigurosamente cada marca original como Aromanza, Sagrada Madre e Iluminarte.</p>
        </div>

        <div style={{ backgroundColor: '#f9fafb', padding: '30px', borderRadius: '20px', border: '1px solid #e5e7eb', textAlign: 'center' }}>
          <FaTruck size={35} color={azulModerno} style={{ marginBottom: '15px' }} />
          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '10px' }}>Logística Segura</h3>
          <p style={{ color: '#6b7280', fontSize: '0.95rem' }}>Despachos rápidos y seguros directamente desde nuestro depósito en Mendoza.</p>
        </div>
      </div>
    </div>
  );
}