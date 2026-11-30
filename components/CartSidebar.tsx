"use client";
import React, { useState } from 'react';
import {
  FaShoppingCart, FaTimes, FaMinus, FaPlus,
  FaWhatsapp, FaStore, FaMotorcycle,
  FaBoxOpen, FaFilePdf, FaUserTie, FaTrashAlt
} from 'react-icons/fa';
import { supabase } from '../lib/supabase';

interface Variedad {
  id: string;
  nombre: string;
  codigo?: string;
  imagen_url?: string;
}

interface Producto {
  id: number | string;
  nombre: string;
  precio: number;
  img: string;
}

interface ItemCarrito {
  producto: Producto;
  cantidad: number;
  variedad?: Variedad | null;
}

interface CartSidebarProps {
  carrito: ItemCarrito[];
  setMostrarCarrito: (mostrar: boolean) => void;
  modificarCantidad: (id: number | string, delta: number, variedadId?: string) => void;
  totalCarrito: number;
  finalizarCompraWhatsApp: () => void;
  azulModerno: string;
  metodoEnvio: string;
  setMetodoEnvio: (metodo: string) => void;
  direccion: string;
  setDireccion: (dir: string) => void;
  vendedoresDisponibles?: string[];
  vaciarCarrito: () => void; // 👈 NUEVA PROP INTERFAZ
}

const WHATSAPP_NUMERO = '5492616630845';

export default function CartSidebar({
  carrito, setMostrarCarrito, modificarCantidad, totalCarrito,
  azulModerno, metodoEnvio, setMetodoEnvio,
  direccion, setDireccion,
  vendedoresDisponibles = [],
  vaciarCarrito // 👈 RECIBIMOS LA FUNCIÓN
}: CartSidebarProps) {

  const [pasoCheckout, setPasoCheckout] = useState(false);
  const [nombreCliente, setNombreCliente] = useState('');
  const [telefonoCliente, setTelefonoCliente] = useState('');
  const [provincia, setProvincia] = useState('Mendoza');
  const [departamento, setDepartamento] = useState('');
  const [localidadNueva, setLocalidadNueva] = useState('');
  const [domicilioNuevo, setDomicilioNuevo] = useState('');
  const [codigoPostalNuevo, setCodigoPostalNuevo] = useState('');
  const [transporteNuevo, setTransporteNuevo] = useState('');
  const [vendedorAsignado, setVendedorAsignado] = useState('');
  const [guardando, setGuardando] = useState(false);

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: '12px 16px', borderRadius: '12px',
    backgroundColor: '#f8fafc', border: '1px solid #cbd5e1',
    color: '#1e293b', outline: 'none', boxSizing: 'border-box', fontSize: '0.95rem',
    transition: 'border-color 0.2s', marginTop: '6px'
  };

  const deliveryBtnStyle = (active: boolean): React.CSSProperties => ({
    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
    gap: '10px', padding: '14px', borderRadius: '12px', cursor: 'pointer',
    fontWeight: 'bold', fontSize: '0.9rem', transition: 'all 0.2s',
    border: active ? `2px solid ${azulModerno}` : '1px solid #cbd5e1',
    backgroundColor: active ? '#f0f9ff' : '#ffffff',
    color: active ? azulModerno : '#64748b'
  });

  const totalItems = carrito.reduce((acc, item) => acc + item.cantidad, 0);

  const generarYDescargarPDF = async () => {
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF();

      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.setTextColor(30, 41, 59);
      doc.text("DISTRIBUIDORA INDIA", 105, 25, { align: 'center' });

      doc.setFontSize(14);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(100, 116, 139);
      doc.text("Comprobante de Pedido", 105, 35, { align: 'center' });

      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.5);
      doc.line(20, 42, 190, 42);

      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.setFont("helvetica", "bold");
      doc.text("DATOS DEL CLIENTE", 20, 52);
      
      doc.setFont("helvetica", "normal");
      doc.text(`Nombre: ${nombreCliente || 'No especificado'}`, 20, 60);
      doc.text(`Teléfono: ${telefonoCliente || 'No especificado'}`, 20, 67);
      if (localidadNueva.trim()) {
        doc.text(`Localidad: ${localidadNueva}`, 20, 74);
      }
      if (domicilioNuevo.trim()) {
        doc.text(`Domicilio: ${domicilioNuevo}`, 20, 81);
      }
      if (codigoPostalNuevo.trim()) {
        doc.text(`Código Postal: ${codigoPostalNuevo}`, 20, 88);
      }
      if (transporteNuevo.trim()) {
        doc.text(`Transporte: ${transporteNuevo}`, 20, 95);
      }
      if (vendedorAsignado.trim()) {
        doc.text(`Vendedor asignado: ${vendedorAsignado.trim()}`, 20, localidadNueva.trim() || domicilioNuevo.trim() || codigoPostalNuevo.trim() || transporteNuevo.trim() ? 102 : 74);
      }
      
      const yEntrega = vendedorAsignado.trim() ? 110 : (localidadNueva.trim() || domicilioNuevo.trim() || codigoPostalNuevo.trim() || transporteNuevo.trim() ? 99 : 74);
      doc.text(`Entrega: ${metodoEnvio === 'envio' ? 'Envío a Domicilio' : 'Retiro en Local'}`, 20, yEntrega);
      if (metodoEnvio === 'envio') {
        doc.text(`Dirección: ${direccion}, ${departamento}, ${provincia}`, 20, yEntrega + 7);
      }

      let startY = metodoEnvio === 'envio' ? yEntrega + 16 : yEntrega + 11;
      doc.line(20, startY, 190, startY);
      
      startY += 10;
      doc.setFont("helvetica", "bold");
      doc.text("DETALLE DEL PEDIDO", 20, startY);
      
      startY += 10;
      doc.setFont("helvetica", "normal");
      
      carrito.forEach((item) => {
        const detalleNombre = item.variedad ? `${item.producto.nombre} (${item.variedad.nombre})` : item.producto.nombre;
        const nombreTruncado = detalleNombre.length > 50 ? detalleNombre.substring(0, 47) + "..." : detalleNombre;
        
        doc.text(`${item.cantidad}x  ${nombreTruncado}`, 20, startY);
        doc.text(`$ ${(item.producto.precio * item.cantidad).toLocaleString('es-AR')}`, 190, startY, { align: 'right' });
        startY += 8;
        
        if (startY > 270) {
          doc.addPage();
          startY = 20;
        }
      });

      startY += 5;
      doc.line(20, startY, 190, startY);
      startY += 10;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text("TOTAL ESTIMADO:", 120, startY);
      doc.text(`$ ${totalCarrito.toLocaleString('es-AR')}`, 190, startY, { align: 'right' });

      doc.save("Comprobante_Pedido_Antartida.pdf");

    } catch (error) {
      console.error(error);
      alert("Error al generar el PDF.");
    }
  };

  const enviarPedidoWhatsApp = async () => {
    if (!nombreCliente.trim() || !telefonoCliente.trim()) {
      alert("Por favor, ingresá tu Nombre y Teléfono.");
      return;
    }
    if (metodoEnvio === 'envio' && (!direccion.trim() || !departamento.trim())) {
      alert("Por favor, completá los datos de tu dirección.");
      return;
    }

    try {
      setGuardando(true);

      const direccionCompleta = metodoEnvio === 'envio' 
        ? `${direccion}, ${departamento}, ${provincia}` 
        : 'Retiro en local';

      const vendedorFinal = vendedorAsignado.trim() || null;

      const productosConVendedor = carrito.map(it => ({ ...it, vendedor: vendedorFinal }));

      const { error: errorSupabase } = await supabase
        .from('pedidos_web')
        .insert([{
          nombre: nombreCliente.trim(),
          telefono: telefonoCliente.trim(),
          metodo_envio: metodoEnvio,
          direccion: direccionCompleta,
          productos: productosConVendedor,
          total: totalCarrito,
          estado: 'pendiente',
          vendedor: vendedorFinal,
          localidad: localidadNueva.trim() || null,
          domicilio: domicilioNuevo.trim() || null,
          codigo_postal: codigoPostalNuevo.trim() || null,
          transporte: transporteNuevo || null
        }]);

      if (errorSupabase) {
        console.error("Error al guardar en Supabase:", errorSupabase.message);
        await supabase.from('pedidos_web').insert([{
          nombre: nombreCliente.trim(),
          telefono: telefonoCliente.trim(),
          metodo_envio: metodoEnvio,
          direccion: direccionCompleta,
          productos: productosConVendedor,
          total: totalCarrito,
          estado: 'pendiente'
        }]);
      }

      let mensaje = `✨ *NUEVO PEDIDO - DISTRIBUIDORA INDIA* ✨\n\n`;
      mensaje += `*Datos del Cliente:*\n`;
      mensaje += `👤 Nombre: ${nombreCliente}\n`;
      mensaje += `📱 Teléfono: ${telefonoCliente}\n`;
      if (vendedorFinal) {
        mensaje += `🧑‍💼 Vendedor asignado: ${vendedorFinal}\n`;
      }
      if (localidadNueva.trim()) {
        mensaje += `📍 Localidad: ${localidadNueva.trim()}\n`;
      }
      if (domicilioNuevo.trim()) {
        mensaje += `🏠 Domicilio: ${domicilioNuevo.trim()}\n`;
      }
      if (codigoPostalNuevo.trim()) {
        mensaje += `📮 C.P.: ${codigoPostalNuevo.trim()}\n`;
      }
      if (transporteNuevo.trim()) {
        mensaje += `🚚 Transporte: ${transporteNuevo}\n`;
      }
      mensaje += `\n`;
      
      if (metodoEnvio === 'envio') {
        mensaje += `🚚 *Método:* Envío a domicilio\n`;
        mensaje += `📍 *Dirección:* ${direccionCompleta}\n\n`;
      } else {
        mensaje += `🏪 *Método:* Retiro por el local\n\n`;
      }

      mensaje += `*Detalle del Pedido:*\n`;
      carrito.forEach(item => {
        const textoVariedad = item.variedad ? ` (${item.variedad.nombre})` : '';
        mensaje += `- ${item.cantidad}x ${item.producto.nombre}${textoVariedad} ($${(item.producto.precio * item.cantidad).toLocaleString('es-AR')})\n`;
      });
      
      mensaje += `\n💰 *Total estimado: $${totalCarrito.toLocaleString('es-AR')}*\n\n`;
      mensaje += `¿Me confirman disponibilidad y medios de pago por favor?`;

      window.open(`https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(mensaje)}`, '_blank');
      
      setPasoCheckout(false);
      setMostrarCarrito(false);

    } catch (err) {
      console.error("Error inesperado:", err);
      alert("Ocurrió un error al procesar el pedido.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
      <style>{`
        @media (max-width: 860px) {
          .checkout-modal { max-height: 94vh !important; }
          .checkout-header { padding: 22px 20px !important; }
          .checkout-col-izq { border-right: none !important; padding: 22px 20px !important; }
          .checkout-col-der { padding: 22px 20px !important; }
          .checkout-fila-entrega { flex-direction: column !important; }
        }
        @media (max-width: 480px) {
          .modal-checkout-capa { padding: 0 !important; align-items: stretch !important; }
          .checkout-modal { border-radius: 0 !important; max-height: 100vh !important; }
        }
      `}</style>

      <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', zIndex: 4000, display: 'flex', justifyContent: 'flex-end' }}>
        
        <div
          style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(3px)' }}
          onClick={() => setMostrarCarrito(false)}
        />

        <div style={{
          position: 'relative', width: '100%', maxWidth: '420px', height: '100%',
          backgroundColor: '#ffffff', borderLeft: '1px solid #e5e7eb',
          display: 'flex', flexDirection: 'column',
          boxShadow: '-10px 0 40px rgba(0,0,0,0.1)', zIndex: 4001
        }}>

          <div style={{
            padding: '20px', borderBottom: '1px solid #e5e7eb', backgroundColor: '#ffffff',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <FaShoppingCart color={azulModerno} size={20} />
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#1e293b' }}>Mi pedido</h3>
              {totalItems > 0 && (
                <span style={{
                  backgroundColor: azulModerno, color: '#ffffff',
                  borderRadius: '20px', padding: '3px 10px',
                  fontSize: '0.75rem', fontWeight: 700
                }}>{totalItems} ítems</span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {/* 🧹 BOTÓN DE VACIAR CARRITO */}
              {carrito.length > 0 && (
                <button 
                  onClick={() => {
                    if (confirm("¿Estás seguro de vaciar todo el carrito?")) {
                      vaciarCarrito();
                    }
                  }} 
                  title="Vaciar carrito"
                  style={{ 
                    backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '50%', 
                    width: '36px', height: '36px', display: 'flex', alignItems: 'center', 
                    justifyContent: 'center', color: '#ef4444', cursor: 'pointer', transition: 'background 0.2s' 
                  }}
                >
                  <FaTrashAlt size={14} />
                </button>
              )}

              <button onClick={() => setMostrarCarrito(false)} style={{ backgroundColor: '#f1f5f9', border: 'none', borderRadius: '50%', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', cursor: 'pointer' }}>
                <FaTimes size={16} />
              </button>
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px', backgroundColor: '#f8fafc' }}>
            {carrito.length === 0 ? (
              <div style={{ textAlign: 'center', marginTop: '80px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px' }}>
                <FaBoxOpen size={48} color="#cbd5e1" />
                <p style={{ margin: 0, color: '#64748b', fontSize: '1.05rem', fontWeight: 500 }}>El carrito está vacío</p>
              </div>
            ) : (
              <>
                {carrito.map((item, idx) => {
                  const imagenItem = item.variedad?.imagen_url || item.producto.img;
                  const claveId = item.variedad ? `${item.producto.id}-${item.variedad.id}` : `${item.producto.id}`;
                  
                  return (
                    <div key={claveId || idx} style={{
                      display: 'flex', gap: '14px', backgroundColor: '#ffffff',
                      padding: '12px', borderRadius: '16px',
                      border: '1px solid #e5e7eb', boxShadow: '0 4px 10px rgba(0,0,0,0.02)'
                    }}>
                      <img src={imagenItem} alt={item.producto.nombre} style={{ width: '70px', height: '70px', objectFit: 'cover', borderRadius: '12px', flexShrink: 0, border: '1px solid #f1f5f9' }} />
                      
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minWidth: 0 }}>
                        <div>
                          <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#1e293b', lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                            {item.producto.nombre}
                          </span>
                          {item.variedad && (
                            <span style={{ fontSize: '0.75rem', color: azulModerno, fontWeight: '700', display: 'block', marginTop: '2px' }}>
                              Variedad: {item.variedad.nombre}
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '8px' }}>
                          <span style={{ color: azulModerno, fontWeight: 900, fontSize: '1.05rem' }}>
                            ${(item.producto.precio * item.cantidad).toLocaleString('es-AR')}
                          </span>
                          
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', backgroundColor: '#f1f5f9', borderRadius: '10px', padding: '6px 10px' }}>
                            <button onClick={() => modificarCantidad(item.producto.id, -1, item.variedad?.id)} style={{ backgroundColor: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', padding: 0 }}>
                              <FaMinus size={12} />
                            </button>
                            <span style={{ fontSize: '0.9rem', minWidth: '20px', textAlign: 'center', color: '#1e293b', fontWeight: 800 }}>{item.cantidad}</span>
                            <button onClick={() => modificarCantidad(item.producto.id, 1, item.variedad?.id)} style={{ backgroundColor: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', padding: 0 }}>
                              <FaPlus size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}

                <div style={{ marginTop: '10px', padding: '20px', borderRadius: '16px', backgroundColor: '#ffffff', border: '1px solid #e5e7eb', boxShadow: '0 4px 10px rgba(0,0,0,0.02)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', color: '#64748b', fontWeight: 600 }}>
                    <span>Subtotal</span>
                    <span>${totalCarrito.toLocaleString('es-AR')}</span>
                  </div>
                  <div style={{ height: '1px', backgroundColor: '#e5e7eb' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.2rem', fontWeight: 900, color: '#1e293b' }}>
                    <span>Total a confirmar</span>
                    <span style={{ color: azulModerno }}>${totalCarrito.toLocaleString('es-AR')}</span>
                  </div>
                </div>
              </>
            )}
          </div>

          {carrito.length > 0 && (
            <div style={{ padding: '20px', borderTop: '1px solid #e5e7eb', backgroundColor: '#ffffff' }}>
              <button
                onClick={() => setPasoCheckout(true)}
                style={{
                  width: '100%', backgroundColor: azulModerno, color: '#ffffff',
                  padding: '18px', borderRadius: '14px', border: 'none',
                  fontWeight: 800, fontSize: '1.05rem', cursor: 'pointer',
                  display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px',
                  boxShadow: `0 10px 20px ${azulModerno}40`, transition: 'transform 0.2s'
                }}
              >
                Generar Pedido
              </button>
            </div>
          )}
        </div>
      </div>

      {pasoCheckout && (
        <div className="modal-checkout-capa" style={{
          position: 'fixed', inset: 0, zIndex: 6000,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backgroundColor: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(5px)', padding: '20px'
        }}>
          <div className="checkout-modal" style={{
            backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '800px',
            maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', position: 'relative'
          }}>
            
            <button onClick={() => setPasoCheckout(false)} style={{ position: 'absolute', top: '20px', right: '20px', backgroundColor: '#f1f5f9', border: 'none', borderRadius: '50%', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', cursor: 'pointer', zIndex: 10 }}>
              <FaTimes size={18} />
            </button>

            <div className="checkout-header" style={{ padding: '30px 40px', borderBottom: '1px solid #e5e7eb' }}>
              <h2 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 900, color: '#1e293b' }}>Completar Pedido</h2>
              <p style={{ margin: '8px 0 0', color: '#64748b' }}>Ingresá tus datos para generar el comprobante y enviarlo.</p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap' }}>
              <div className="checkout-col-izq" style={{ flex: '1 1 350px', padding: '30px 40px', borderRight: '1px solid #e5e7eb' }}>
                <h4 style={{ margin: '0 0 20px', fontSize: '1.1rem', color: '#1e293b', fontWeight: 800 }}>1. Tus Datos</h4>
                
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Nombre y Apellido *</label>
                  <input type="text" value={nombreCliente} onChange={e => setNombreCliente(e.target.value)} style={inputStyle} placeholder="Ej: Juan Pérez" />
                </div>
                
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Teléfono (WhatsApp) *</label>
                  <input type="tel" value={telefonoCliente} onChange={e => setTelefonoCliente(e.target.value)} style={inputStyle} placeholder="Ej: 261 555 5555" />
                </div>

                <div style={{ marginBottom: '25px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <FaUserTie size={14} color={azulModerno} /> Vendedor asignado (Opcional)
                  </label>
                  <input 
                    type="text" 
                    value={vendedorAsignado} 
                    onChange={e => setVendedorAsignado(e.target.value)} 
                    style={inputStyle} 
                    placeholder="Ej: Nombre del vendedor (si te atendió alguno)" 
                  />
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px', display: 'block' }}>
                    Si ningún vendedor te atendió previamente, podés dejarlo en blanco y se asignará luego.
                  </span>
                </div>
                <div style={{ marginBottom: '25px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: '5px' }}>Localidad</label>
                  <input type="text" value={localidadNueva} onChange={e => setLocalidadNueva(e.target.value)} style={inputStyle} placeholder="Ej: Capital Federal" />
                </div>
                <div style={{ marginBottom: '25px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: '5px' }}>Domicilio</label>
                  <input type="text" value={domicilioNuevo} onChange={e => setDomicilioNuevo(e.target.value)} style={inputStyle} placeholder="Ej: Av. Siempre Viva 123" />
                </div>
                <div style={{ marginBottom: '25px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: '5px' }}>Código Postal</label>
                  <input type="text" value={codigoPostalNuevo} onChange={e => setCodigoPostalNuevo(e.target.value)} style={inputStyle} placeholder="Ej: 5500" />
                </div>
                <div style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: '5px' }}>Transporte</label>
                  <select value={transporteNuevo} onChange={e => setTransporteNuevo(e.target.value)} style={{ ...inputStyle, padding: '10px' }}>
                    <option value="">Sin transporte asignado</option>
                    <option value="Propio">Propio</option>
                    <option value="Tercero">Tercero</option>
                    <option value="Correo">Correo</option>
                  </select>
                </div>

                <h4 style={{ margin: '0 0 20px', fontSize: '1.1rem', color: '#1e293b', fontWeight: 800 }}>2. Método de Entrega</h4>
                <div className="checkout-fila-entrega" style={{ display: 'flex', gap: '15px', marginBottom: '20px' }}>
                  <button onClick={() => setMetodoEnvio('retiro')} style={deliveryBtnStyle(metodoEnvio === 'retiro')}>
                    <FaStore size={18} /> Retiro en local
                  </button>
                  <button onClick={() => setMetodoEnvio('envio')} style={deliveryBtnStyle(metodoEnvio === 'envio')}>
                    <FaMotorcycle size={18} /> Envío
                  </button>
                </div>

                {metodoEnvio === 'envio' && (
                  <div style={{ backgroundColor: '#f8fafc', padding: '20px', borderRadius: '16px', border: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    <div>
                      <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Provincia</label>
                      <input type="text" value={provincia} onChange={e => setProvincia(e.target.value)} style={inputStyle} />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Departamento / Ciudad</label>
                      <input type="text" value={departamento} onChange={e => setDepartamento(e.target.value)} style={inputStyle} placeholder="Ej: Guaymallén" />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Dirección exacta</label>
                      <input type="text" value={direccion} onChange={e => setDireccion(e.target.value)} style={inputStyle} placeholder="Calle, número, piso..." />
                    </div>
                  </div>
                )}
              </div>

              <div className="checkout-col-der" style={{ flex: '1 1 300px', padding: '30px 40px', backgroundColor: '#f8fafc' }}>
                <h4 style={{ margin: '0 0 20px', fontSize: '1.1rem', color: '#1e293b', fontWeight: 800 }}>Resumen del Pedido</h4>
                
                <div style={{ maxHeight: '200px', overflowY: 'auto', marginBottom: '20px', paddingRight: '10px' }}>
                  {carrito.map((item, i) => {
                    const textoVariedad = item.variedad ? ` (${item.variedad.nombre})` : '';
                    return (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px', fontSize: '0.9rem', color: '#475569' }}>
                        <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingRight: '10px' }}>
                          {item.cantidad}x {item.producto.nombre}{textoVariedad}
                        </span>
                        <span style={{ fontWeight: 700, color: '#1e293b' }}>${(item.producto.precio * item.cantidad).toLocaleString('es-AR')}</span>
                      </div>
                    );
                  })}
                </div>
                
                <div style={{ borderTop: '2px dashed #cbd5e1', paddingTop: '15px', marginBottom: '30px', display: 'flex', justifyContent: 'space-between', fontSize: '1.25rem', fontWeight: 900, color: '#1e293b' }}>
                  <span>TOTAL:</span>
                  <span style={{ color: azulModerno }}>${totalCarrito.toLocaleString('es-AR')}</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <button 
                    onClick={generarYDescargarPDF}
                    style={{
                      width: '100%', backgroundColor: '#ffffff', color: '#1e293b',
                      padding: '16px', borderRadius: '12px', border: '1px solid #cbd5e1',
                      fontWeight: 800, fontSize: '0.95rem', cursor: 'pointer',
                      display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px'
                    }}
                  >
                    <FaFilePdf size={18} color="#ef4444" /> Descargar PDF (Comprobante)
                  </button>
                  
                  <button 
                    onClick={enviarPedidoWhatsApp}
                    disabled={guardando}
                    style={{
                      width: '100%', backgroundColor: '#25d366', color: '#ffffff',
                      padding: '16px', borderRadius: '12px', border: 'none',
                      fontWeight: 800, fontSize: '0.95rem', cursor: guardando ? 'not-allowed' : 'pointer',
                      opacity: guardando ? 0.7 : 1,
                      display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px',
                      boxShadow: '0 10px 20px rgba(37,211,102,0.25)'
                    }}
                  >
                    <FaWhatsapp size={20} /> {guardando ? 'Guardando...' : 'Enviar Pedido por WhatsApp'}
                  </button>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}
    </>
  );
}