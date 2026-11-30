"use client";
import React from 'react';
import { FaMapMarkerAlt, FaPhoneAlt, FaClock, FaWhatsapp } from 'react-icons/fa';

interface ContactoProps {
  azulModerno: string;
}

export default function ContactoView({ azulModerno }: ContactoProps) {
  return (
    <div style={{ padding: '60px clamp(16px, 1.6vw, 24px)', margin: '0 auto', color: '#1f2937' }}>
      <h1 style={{ fontSize: '2.5rem', fontWeight: 900, marginBottom: '20px', textAlign: 'center' }}>
        Contacto <span style={{ color: azulModerno }}>Comercial</span>
      </h1>
      
      <p style={{ fontSize: '1.1rem', lineHeight: 1.7, color: '#4b5563', textAlign: 'center', marginBottom: '40px' }}>
        ¿Tenés dudas sobre listas mayoristas o querés consultar por stock? Comunicate con nosotros.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '30px', alignItems: 'center' }}>
        <div style={{ backgroundColor: '#f9fafb', borderRadius: '25px', padding: '35px', border: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: '#111827', margin: 0 }}>Canales Directos</h3>
          
          <p style={{ display: 'flex', alignItems: 'center', gap: '15px', margin: 0, fontSize: '1.05rem', color: '#4b5563' }}>
            <FaMapMarkerAlt color={azulModerno} size={22} /> Pasaje San Martin - Av. San Martin 1136 Local 48, Mendoza.
          </p>
          <p style={{ display: 'flex', alignItems: 'center', gap: '15px', margin: 0, fontSize: '1.05rem', color: '#4b5563' }}>
            <FaClock color={azulModerno} size={22} /> Lunes a Viernes: 09:00 a 19:00 hs
          </p>
          <p style={{ display: 'flex', alignItems: 'center', gap: '15px', margin: 0, fontSize: '1.05rem', color: '#4b5563' }}>
            <FaPhoneAlt color={azulModerno} size={22} /> Atención comercial personalizada
          </p>

          <a 
            href="https://wa.me/2616408145?text=Hola!%20Quiero%20hacer%20una%20consulta"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              backgroundColor: '#25d366',
              color: '#ffffff',
              padding: '14px 20px',
              borderRadius: '14px',
              fontWeight: 800,
              textDecoration: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              marginTop: '10px',
              boxShadow: '0 4px 12px rgba(37,211,102,0.3)'
            }}
          >
            <FaWhatsapp size={20} /> Escribinos por WhatsApp
          </a>
        </div>

        <div style={{ height: '350px', borderRadius: '25px', overflow: 'hidden', border: '1px solid #e5e7eb', boxShadow: '0 4px 15px rgba(0,0,0,0.05)' }}>
          <iframe 
            src="https://maps.google.com/maps?q=Pasaje%20San%20Martin%20-%20Av.%20San%20Martin%201136%20Local%2048,%20Mendoza&t=&z=15&ie=UTF8&iwloc=&output=embed" 
            width="100%" 
            height="100%" 
            style={{ border: 0 }} 
            allowFullScreen={true} 
            loading="lazy" 
            title="Ubicación Librería Antártida"
          />
        </div>
      </div>
    </div>
  );
}