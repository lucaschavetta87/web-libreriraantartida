"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import WhatsAppChat from '../components/WhatsAppChat';
import { FaCheckCircle, FaMapMarkerAlt, FaPhoneAlt, FaClock, FaTruck, FaShieldAlt, FaPercent, FaStar } from 'react-icons/fa';

// Importación de componentes modulares adaptados
import Navbar from '../components/Navbar';
import CatalogoView, { type DestinoCatalogo } from '../components/CatalogoView';
import CartSidebar from '../components/CartSidebar';
import NosotrosView from '../components/NosotrosVIew';
import ContactoView from '../components/ContactoView';

// 1. NUEVAS INTERFACES (Compatibles con CatalogoView)
interface Variedad {
  id: string;
  nombre: string;
  codigo?: string;
  imagen_url?: string;
}

interface Producto { 
  id: number;
  nombre: string; 
  precio: number; 
  img: string; 
  categoria: string;
  subcategoria?: string; 
  subsubcategoria?: string;
  descripcion?: string;
  variedades?: Variedad[];
  sin_stock?: boolean;
}

interface ItemCarrito { 
  producto: Producto; 
  cantidad: number;
  variedad?: Variedad | null;
}

interface CategoriaBD {
  id: string | number;
  label?: string | null;
  nombre?: string | null;
  imagen_url?: string | null;
  orden?: number | null;
  es_principal?: boolean | null;
  visible_web?: boolean | null;
}

interface CategoriaPortada {
  id: string;
  label: string;
  imagen: string;
  descripcion: string;
  count: number;
}

// Configuración de branding temático de la web
interface BrandingConfig {
  tema_activo: string | null;
  mensaje_tema: string;
  color_primario: string;
  color_secundario: string;
  imagen_fondo: string | null;
  imagen_banner: string | null;
}

// Filas de la tabla `portada_web`, configuradas desde el sistema de gestion.
interface ItemPortada {
  id: number;
  tipo: string;
  orden: number;
  stock_id: number | null;
  imagen_url: string | null;
  precio_oferta: number | null;
  titulo: string | null;
  activo: boolean;
}

// Duracion del desvanecido + difuminado entre fotos del hero
const DURACION_TRANSICION_FONDO = 2000;

// Paleta de los 5 bloques del logo de Librería Antártida
const COLORES_ANTARTIDA = ['#c81e78', '#eab308', '#dc2626', '#16a34a', '#0284c7'];

const normalizarCategoria = (valor: unknown) => String(valor ?? '').trim().toLowerCase();

const formatearCategoria = (valor: string) => valor
  .replace(/[_-]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/\b\w/g, (letra) => letra.toUpperCase());

export default function LibreriaAntartidaMendoza() {

  // --- ESTADOS DE ENVÍO Y COMPRA ---
  const [metodoEnvio, setMetodoEnvio] = useState('retiro'); 
  const [direccion, setDireccion] = useState('');

  // --- ESTADOS DE NAVEGACIÓN ---
  const [vista, setVista] = useState<'inicio' | 'catalogo' | 'nosotros' | 'contacto'>('inicio');

  // --- ESTADOS DE PRODUCTOS Y CARRITO ---
  const [productosBase, setProductosBase] = useState<Producto[]>([]);
  const [categoriasBase, setCategoriasBase] = useState<CategoriaBD[]>([]);
  const [categoriasOcultas, setCategoriasOcultas] = useState<Set<string>>(new Set());
  const [branding, setBranding] = useState<BrandingConfig>({ tema_activo: null, mensaje_tema: '', color_primario: '#111111', color_secundario: '#ffffff', imagen_fondo: null, imagen_banner: null });
  const colorPrincipal = branding.tema_activo ? branding.color_primario : "#111111";
  const [categoriaActiva, setCategoriaActiva] = useState<string>('todos');
  const [busquedaTermino, setBusquedaTermino] = useState('');
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
  const [mostrarCarrito, setMostrarCarrito] = useState(false);
  const [notificacion, setNotificacion] = useState<string | null>(null);
  const [paginaActual, setPaginaActual] = useState(1);
  const [destinoCatalogo, setDestinoCatalogo] = useState<DestinoCatalogo | null>(null);
  const productosPorPagina = 8;

  // --- ESTADO DE LA PORTADA CONFIGURADA DESDE EL SISTEMA ---
  const [filasNovedades, setFilasNovedades] = useState<ItemPortada[]>([]);
  const [filasOfertas, setFilasOfertas] = useState<ItemPortada[]>([]);
  const [bannersHero, setBannersHero] = useState<string[]>([]);
  const [portadaResuelta, setPortadaResuelta] = useState(false);
  const [galeriaIniciada, setGaleriaIniciada] = useState(false);

  // --- ESTADO DEL SLIDER DE IMÁGENES DE FONDO ---
  const [imagenFondoIndex, setImagenFondoIndex] = useState(0);
  const [imagenFondoPrevia, setImagenFondoPrevia] = useState<number | null>(null);
  const imagenFondoIndexRef = useRef(0);
  imagenFondoIndexRef.current = imagenFondoIndex;

  // RECARGA SIEMPRE ARRIBA DEL TODO
  useEffect(() => {
    const alTope = () => {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual';
      }
      window.scrollTo(0, 0);
    };
    alTope();
    const timers = [300, 1000, 1600, 2400].map((ms) => setTimeout(alTope, ms));
    return () => timers.forEach(clearTimeout);
  }, []);

  // RECUPERAR RESPALDO DEL CARRITO SI DEVUELVE MERCADO PAGO
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const status = params.get('status') || params.get('collection_status');
      if (status === 'approved') {
        const respaldo = localStorage.getItem('carrito_respaldo');
        if (respaldo) {
          setCarrito(JSON.parse(respaldo));
          localStorage.removeItem('carrito_respaldo');
        }
      }
    }
  }, []);

  // RESTAURAR CARRITO PERSISTIDO AL CARGAR LA PAGINA
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const guardado = localStorage.getItem('carrito_local');
      if (!guardado) return;
      const items = JSON.parse(guardado);
      if (Array.isArray(items)) {
        const id = setTimeout(() => setCarrito(items), 0);
        return () => clearTimeout(id);
      }
    } catch (err) {
      console.error('Error restaurando carrito:', err);
    }
  }, []);

  // PERSISTIR EL CARRITO EN LOCALSTORAGE
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('carrito_local', JSON.stringify(carrito));
    }
  }, [carrito]);

  // --- TRAER STOCK DE SUPABASE ---
  const cargarProductosNube = async () => {
    try {
      const [stockRes, categoriasRes, portadaRes, subsRes, subsubsRes, brandingRes] = await Promise.all([
        supabase
          .from('stock')
          .select('*')
          .order('nombre', { ascending: true }),
        supabase
          .from('categorias')
          .select('*'),
        supabase
          .from('portada_web')
          .select('*')
          .eq('activo', true)
          .order('orden', { ascending: true }),
        supabase.from('subcategorias').select('*'),
        supabase.from('subsubcategorias').select('*'),
        supabase.from('configuracion_web').select('*').eq('id', 'config').single()
      ]);

      const { data, error } = stockRes;
      const { data: categorias, error: categoriasError } = categoriasRes;
      const { data: portada, error: portadaError } = portadaRes;
      const { data: subs } = subsRes;
      const { data: subsubs } = subsubsRes;
      const { data: brandingData, error: brandingError } = brandingRes;

      if (!brandingError && brandingData) {
        setBranding({
          tema_activo: brandingData.tema_activo || null,
          mensaje_tema: brandingData.mensaje_tema || '',
          color_primario: brandingData.color_primario || '#111111',
          color_secundario: brandingData.color_secundario || '#ffffff',
          imagen_fondo: brandingData.imagen_fondo || null,
          imagen_banner: brandingData.imagen_banner || null
        });
      }

      const catsOcultas = new Set(
        (categorias || []).filter((c: any) => c?.visible_web === false).map((c: any) => normalizarCategoria(c.id))
      );
      const clavesDeSub = (s: any) =>
        `${normalizarCategoria(s.categoria)}|${String(s.nombre ?? '').trim().toLowerCase()}`;
      const subsOcultas = new Set((subs || []).filter((s: any) => s?.visible_web === false).map(clavesDeSub));
      const subsubsOcultas = new Set(
        (subsubs || [])
          .filter((s: any) => s?.visible_web === false)
          .map((s: any) =>
            `${normalizarCategoria(s.categoria)}|${String(s.subcategoria ?? '').trim().toLowerCase()}|${String(s.nombre ?? '').trim().toLowerCase()}`
          )
      );

      const ocultaEnWeb = (fila: any): boolean => {
        if (fila?.visible_web === false) return true;
        const cat = normalizarCategoria(fila?.categoria) || 'general';
        if (catsOcultas.has(cat)) return true;
        const sub = String(fila?.subcategoria ?? '').trim().toLowerCase();
        if (sub && subsOcultas.has(`${cat}|${sub}`)) return true;
        const subsub = String(fila?.subsubcategoria ?? '').trim().toLowerCase();
        if (subsub && subsubsOcultas.has(`${cat}|${sub}|${subsub}`)) return true;
        return false;
      };

      if (portadaError) {
        console.warn('Tabla portada_web no disponible, se usan valores por defecto:', portadaError.message);
        setFilasNovedades([]);
        setFilasOfertas([]);
        setBannersHero([]);
        setPortadaResuelta(true);
      } else if (portada) {
        const filas = portada as ItemPortada[];
        setFilasNovedades(filas.filter(f => f.tipo === 'novedad'));
        setFilasOfertas(filas.filter(f => f.tipo === 'oferta'));
        setBannersHero(
          portada
            .filter(f => f.tipo === 'banner' && f.imagen_url)
            .map(f => f.imagen_url as string)
        );
        setPortadaResuelta(true);
      }

      if (categoriasError) {
        console.error('Error cargando categorías:', categoriasError);
      } else if (categorias) {
        setCategoriasBase(categorias as CategoriaBD[]);
        setCategoriasOcultas(new Set(
          categorias.filter((c: any) => c?.visible_web === false).map((c: any) => normalizarCategoria(c.id))
        ));
      }
        
      if (error) {
        console.error("Detalle exacto de Supabase:", JSON.stringify(error, null, 2));
        return;
      }
      
      if (data) {
        const mapeados = data
          .filter((item: any) => !ocultaEnWeb(item))
          .map((item: any) => ({
          id: Number(item.id),
          nombre: item.nombre,
          precio: Number(item.precio_mayorista || 0),
          img: item.imagen_url || `https://picsum.photos/seed/${item.id}/300/300`,
          categoria: String(item.categoria || 'general').toLowerCase().trim(),
          subcategoria: item.subcategoria ? String(item.subcategoria).toLowerCase().trim() : undefined,
          subsubcategoria: item.subsubcategoria ? String(item.subsubcategoria).toLowerCase().trim() : undefined,
          descripcion: item.descripcion || 'Consulte variedades disponibles.',
          variedades: Array.isArray(item.variedades) ? item.variedades : [],
          sin_stock: Boolean(item.sin_stock)
        }));
        setProductosBase(mapeados);
      }
    } catch (err: any) { 
      console.error("Falla en la red o promesa:", JSON.stringify(err, null, 2)); 
    }
  };

  useEffect(() => { cargarProductosNube(); }, []);

  // --- FILTRADO Y PAGINACIÓN ---
  const productosFiltrados = useMemo(() => {
    return productosBase.filter(p => {
      const pasaCategoria = categoriaActiva === 'todos' || p.categoria === categoriaActiva;
      return pasaCategoria && p.nombre.toLowerCase().includes(busquedaTermino.toLowerCase().trim());
    });
  }, [productosBase, categoriaActiva, busquedaTermino]);

  const conteoProductosPorCategoria = useMemo(() => {
    const conteos: Record<string, number> = {};
    productosBase.forEach(producto => {
      const categoria = normalizarCategoria(producto.categoria);
      if (!categoria) return;
      conteos[categoria] = (conteos[categoria] || 0) + 1;
    });
    return conteos;
  }, [productosBase]);

  const categoriasPrincipales = useMemo(() => {
    const porDefecto: CategoriaPortada[] = [];
    const marcadasTodas = categoriasBase.filter(categoria => categoria.es_principal === true);
    const marcadas = marcadasTodas.filter(categoria => !categoriasOcultas.has(normalizarCategoria(categoria.id)));

    const base = marcadasTodas.length > 0
      ? marcadas
          .sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0))
          .map((categoria) => {
            const id = normalizarCategoria(categoria.id);
            const deFabrica = porDefecto.find(c => c.id === id);
            const imagenSubida = String(categoria.imagen_url || '').trim();
            return {
              id,
              label: String(categoria.label || categoria.nombre || formatearCategoria(id)).trim(),
              imagen: imagenSubida || deFabrica?.imagen || '/imagenes/banner.webp',
              descripcion: deFabrica?.descripcion || '',
              count: 0
            };
          })
      : porDefecto;

    return base.map(categoria => ({
      ...categoria,
      count: conteoProductosPorCategoria[categoria.id] || 0
    }));
  }, [categoriasBase, categoriasOcultas, conteoProductosPorCategoria]);

  const categoriasAdicionales = useMemo(() => {
    const idsPrincipales = new Set(categoriasPrincipales.map(categoria => categoria.id));
    const categoriasPorId = new Map<string, { id: string; label: string; imagen: string }>();

    categoriasBase.forEach(categoria => {
      if (categoriasOcultas.has(normalizarCategoria(categoria.id))) return;
      const id = normalizarCategoria(categoria.id);
      if (!id || idsPrincipales.has(id)) return;
      const label = String(categoria.label || categoria.nombre || formatearCategoria(id)).trim();
      const imagenCategoria = String(categoria.imagen_url || '').trim();
      categoriasPorId.set(id, {
        id,
        label,
        imagen: imagenCategoria || productosBase.find(producto => normalizarCategoria(producto.categoria) === id)?.img || '/imagenes/banner.webp'
      });
    });

    productosBase.forEach(producto => {
      const id = normalizarCategoria(producto.categoria);
      if (!id || idsPrincipales.has(id) || categoriasPorId.has(id)) return;
      categoriasPorId.set(id, {
        id,
        label: formatearCategoria(id),
        imagen: producto.img || '/imagenes/banner.webp'
      });
    });

    return Array.from(categoriasPorId.values())
      .map(categoria => ({
        ...categoria,
        count: conteoProductosPorCategoria[categoria.id] || 0
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es', { sensitivity: 'base' }));
  }, [categoriasBase, categoriasOcultas, conteoProductosPorCategoria, productosBase]);

  const categoriasCarrusel = useMemo(() => {
    const MAX_FOTOS = 10;

    return [...categoriasPrincipales, ...categoriasAdicionales]
      .map((categoria) => {
        const idCat = normalizarCategoria(categoria.id);
        const productos = productosBase
          .filter((p) => normalizarCategoria(p.categoria) === idCat)
          .filter((p) => p.img && !p.sin_stock)
          .slice(0, MAX_FOTOS)
          .map((p) => ({ id: p.id, nombre: p.nombre, img: p.img }));

        return { ...categoria, productos };
      })
      .filter((categoria) => categoria.productos.length > 0);
  }, [categoriasPrincipales, categoriasAdicionales, productosBase]);

  const abrirCategoria = (categoriaId: string) => {
    setCategoriaActiva(categoriaId);
    setBusquedaTermino('');
    setVista('catalogo');
    setDestinoCatalogo({ tipo: 'grid' });
  };

  useEffect(() => { setPaginaActual(1); }, [categoriaActiva, busquedaTermino]);

  const productosPaginados = useMemo(() => {
    const inicio = (paginaActual - 1) * productosPorPagina;
    return productosFiltrados.slice(inicio, inicio + productosPorPagina);
  }, [productosFiltrados, paginaActual]);

  const totalPaginas = Math.ceil(productosFiltrados.length / productosPorPagina);

  const novedadesMarquee = useMemo(() => {
    if (productosBase.length === 0) return [];
    const topNovedades = productosBase.slice(0, 10);
    return [...topNovedades, ...topNovedades, ...topNovedades];
  }, [productosBase]);

  const resolverProductosPortada = useCallback((filas: ItemPortada[]) => {
    const resueltos: { producto: Producto; precioOferta?: number | null }[] = [];
    filas.forEach(fila => {
      if (fila.stock_id == null) return;
      const producto = productosBase.find(p => Number(p.id) === Number(fila.stock_id));
      if (!producto) return;
      resueltos.push({ producto, precioOferta: fila.precio_oferta ?? null });
    });
    return resueltos;
  }, [productosBase]);

  const novedadesFinales = useMemo(() => {
    if (filasNovedades.length > 0) return resolverProductosPortada(filasNovedades);
    return [...productosBase]
      .sort((a, b) => Number(b.id) - Number(a.id))
      .slice(0, 12)
      .map(producto => ({ producto, precioOferta: null }));
  }, [filasNovedades, productosBase, resolverProductosPortada]);

  const ofertasFinales = useMemo(() => {
    if (filasOfertas.length === 0) return [];
    return resolverProductosPortada(filasOfertas);
  }, [filasOfertas, resolverProductosPortada]);

  const poolAcordeaProductos = useMemo(() => {
    const vistos = new Set<number>();
    const pool: Producto[] = [];
    const agregar = (p?: Producto) => {
      if (p && p.img && !vistos.has(p.id)) { vistos.add(p.id); pool.push(p); }
    };
    ofertasFinales.forEach((x) => agregar(x.producto));
    novedadesFinales.forEach((x) => agregar(x.producto));
    if (pool.length < 6) {
      [...productosBase].sort(() => Math.random() - 0.5).forEach((p) => agregar(p));
    }
    return pool;
  }, [ofertasFinales, novedadesFinales, productosBase]);

  const ACORDEON_CANT = 6;
  const [accordionItems, setAccordionItems] = useState<Producto[]>([]);
  useEffect(() => {
    if (poolAcordeaProductos.length === 0) return;
    const elegir = () => {
      const barajado = [...poolAcordeaProductos].sort(() => Math.random() - 0.5);
      setAccordionItems(barajado.slice(0, Math.min(ACORDEON_CANT, barajado.length)));
    };
    elegir();
    const t = setInterval(elegir, 13000);
    return () => clearInterval(t);
  }, [poolAcordeaProductos]);

  const abrirProductoDesdePortada = useCallback((p: Producto) => {
    setBusquedaTermino('');
    setCategoriaActiva('todos');
    setVista('catalogo');
    setDestinoCatalogo({ tipo: 'producto', id: Number(p.id) });
  }, []);

  const abrirProductoAcordeon = useCallback((nombre: string) => {
    setBusquedaTermino(nombre);
    setVista('catalogo');
    const primero = productosBase.find(p => p.nombre === nombre);
    setDestinoCatalogo(primero
      ? { tipo: 'producto', id: Number(primero.id) }
      : { tipo: 'grid' });
  }, [productosBase]);

  useEffect(() => {
    if (vista !== 'inicio') return;
    const t = setTimeout(() => setGaleriaIniciada(true), 4000);
    return () => clearTimeout(t);
  }, [vista]);

  useEffect(() => {
    const imagenesHeroFinales = bannersHero;
    if (vista === 'inicio' && portadaResuelta && galeriaIniciada && imagenesHeroFinales.length > 0) {
      const intervalo = setInterval(() => {
        setImagenFondoPrevia(prev => prev ?? imagenFondoIndexRef.current);
        setImagenFondoIndex((prev) => (prev + 1) % imagenesHeroFinales.length);
      }, 7000);
      return () => clearInterval(intervalo);
    }
  }, [vista, portadaResuelta, galeriaIniciada, bannersHero]);

  useEffect(() => {
    if (imagenFondoPrevia === null) return;
    const t = setTimeout(() => setImagenFondoPrevia(null), DURACION_TRANSICION_FONDO + 100);
    return () => clearTimeout(t);
  }, [imagenFondoPrevia]);

  // --- MANEJO DEL CARRITO ---
  const agregarAlCarrito = (p: Producto | any, cantidad: number = 1, variedad?: Variedad | null) => {
    const producto: Producto = {
      ...p,
      id: typeof p.id === 'string' ? parseInt(p.id, 10) : p.id
    };

    setCarrito(prev => {
      const index = prev.findIndex(item => 
        item.producto.id === producto.id && 
        item.variedad?.id === variedad?.id
      );

      if (index >= 0) {
        const nuevoCarrito = [...prev];
        nuevoCarrito[index].cantidad += cantidad;
        return nuevoCarrito;
      } else {
        return [...prev, { producto, cantidad, variedad }];
      }
    });
    setNotificacion("¡Producto agregado al pedido con éxito!");
  };

  const setCantidadEnCarrito = (p: Omit<Producto, 'id'> & { id: number | string }, cantidad: number, variedad?: Variedad | null) => {
    const producto: Producto = {
      ...p,
      id: typeof p.id === 'string' ? parseInt(p.id, 10) : p.id
    };

    setCarrito(prev => {
      const index = prev.findIndex(item => 
        item.producto.id === producto.id && 
        item.variedad?.id === variedad?.id
      );

      if (index >= 0) {
        const nuevoCarrito = [...prev];
        nuevoCarrito[index].cantidad = cantidad;
        return nuevoCarrito;
      } else {
        return [...prev, { producto, cantidad, variedad }];
      }
    });
    setNotificacion("¡Cantidad actualizada en el pedido!");
  };

  useEffect(() => {
    if (notificacion) {
      const timer = setTimeout(() => setNotificacion(null), 2500);
      return () => clearTimeout(timer);
    }
  }, [notificacion]);

  const modificarCantidad = (id: string | number, delta: number, variedadId?: string) => {
    const numId = typeof id === 'string' ? parseInt(id, 10) : id;
    setCarrito(prev => prev.map(item => {
      const matchProducto = item.producto.id === numId;
      const matchVariedad = variedadId !== undefined ? item.variedad?.id === variedadId : true;
      if (matchProducto && matchVariedad) {
        return { ...item, cantidad: item.cantidad + delta };
      }
      return item;
    }).filter(item => item.cantidad > 0));
  };

  const totalCarrito = carrito.reduce((acc, item) => acc + (item.producto.precio * item.cantidad), 0);
  const cantidadTotal = carrito.reduce((acc, item) => acc + item.cantidad, 0);

  const finalizarCompraWhatsApp = () => {
    if (carrito.length === 0) return;
    
    let mensaje = `✨ *NUEVO PEDIDO - DISTRIBUIDORA INDIA MENDOZA* ✨\n\n`;
    
    carrito.forEach(item => { 
      const nombreVariedad = item.variedad ? ` (${item.variedad.nombre})` : '';
      mensaje += `- ${item.cantidad}x ${item.producto.nombre}${nombreVariedad} ($${(item.producto.precio * item.cantidad).toLocaleString('es-AR')})\n`; 
    });
    
    mensaje += `\n*Total estimado: $${totalCarrito.toLocaleString('es-AR')}*\n\n`;
    
    if (metodoEnvio === 'envio') {
      mensaje += `📦 *Método:* Envío a domicilio\n`;
      mensaje += `📍 *Dirección:* ${direccion || 'No especificada'}\n\n`;
    } else {
      mensaje += `🛍️ *Método:* Retiro por el depósito/local\n\n`;
    }
    
    mensaje += `¿Me confirman stock total y medios de pago por favor?`;
    
    window.open(`https://wa.me/5492614603074?text=${encodeURIComponent(mensaje)}`, '_blank');
  };

  return (
    <div style={{
      position: 'relative',
      minHeight: '100vh',
      backgroundColor: branding.tema_activo ? branding.color_secundario : '#ffffff',
      color: '#111111',
      fontFamily: "'Inter', 'Helvetica Neue', Arial, sans-serif",
      overflowX: 'hidden'
    }}>
      
      {branding.tema_activo && (
        <style>{`
          :root {
            --tema-color: ${branding.color_primario};
            --tema-secundario: ${branding.color_secundario};
          }
          .tema-banner {
            background: linear-gradient(135deg, ${branding.color_primario}22, ${branding.color_secundario});
          }
          .tema-boton {
            background-color: ${branding.color_primario} !important;
            border-color: ${branding.color_primario} !important;
            color: ${branding.color_secundario} !important;
          }
          .tema-boton:hover {
            opacity: 0.9;
          }
          .tema-mensaje {
            color: ${branding.color_primario};
            font-weight: 800;
          }
        `}</style>
      )}
      
      <style>{`
        @keyframes scrollLeft {
          0% { transform: translateX(0); }
          100% { transform: translateX(-33.33%); }
        }
        .novedades-marquee {
          display: flex;
          width: max-content;
          animation: scrollLeft 45s linear infinite;
        }
        .novedades-marquee:hover {
          animation-play-state: paused;
        }
        .marquee-item {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 0 28px;
          border-right: 1px solid #e5e5e5;
          cursor: pointer;
          transition: opacity 0.2s ease;
        }
        .marquee-item:hover {
          opacity: 0.65;
        }

        /* Botones estilo editorial Antártida (rectangulares, alto contraste) */
        .antartida-btn-primary {
          background-color: #111111;
          color: #ffffff;
          border: 2px solid #111111;
          padding: 16px 34px;
          border-radius: 0px;
          font-size: 0.95rem;
          font-weight: 800;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          cursor: pointer;
          transition: background-color 0.2s ease, color 0.2s ease, transform 0.15s ease;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .antartida-btn-primary:hover {
          background-color: #2b2b2b;
          border-color: #2b2b2b;
        }

        .antartida-btn-secondary {
          background-color: #ffffff;
          color: #111111;
          border: 2px solid #111111;
          padding: 16px 34px;
          border-radius: 0px;
          font-size: 0.95rem;
          font-weight: 800;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          text-decoration: none;
          cursor: pointer;
          transition: background-color 0.2s ease, color 0.2s ease;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }
        .antartida-btn-secondary:hover {
          background-color: #111111;
          color: #ffffff;
        }

        /* Tarjetas de categoría con línea inferior de color (estilo menú Antártida) */
        .antartida-cat-card {
          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          width: 100%;
          min-height: 230px;
          background-color: #ffffff;
          border: 1.5px solid #e5e5e5;
          border-radius: 0px;
          padding: 0;
          text-align: left;
          cursor: pointer;
          overflow: hidden;
          transition: border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
        }
        .antartida-cat-card:hover,
        .antartida-cat-card:focus-visible {
          border-color: #111111;
          transform: translateY(-3px);
          box-shadow: 0 10px 24px rgba(0, 0, 0, 0.07);
          outline: none;
        }

        /* Tarjetas de beneficios limpias */
        .antartida-feature-card {
          background-color: #ffffff;
          border: 1.5px solid #e5e5e5;
          border-radius: 0px;
          padding: 32px 28px;
          text-align: left;
          transition: border-color 0.2s ease;
        }
        .antartida-feature-card:hover {
          border-color: #111111;
        }

        .notificacion-toast {
          position: fixed;
          top: 96px;
          right: 24px;
          background-color: #ffffff;
          border: 2px solid #111111;
          border-radius: 0px;
          padding: 14px 22px;
          color: #111111;
          display: flex;
          align-items: center;
          gap: 12px;
          z-index: 5000;
          box-shadow: 6px 6px 0px #111111;
          font-weight: 800;
          font-size: 0.9rem;
          max-width: calc(100vw - 40px);
        }

        @media (max-width: 600px) {
          .notificacion-toast {
            left: 16px;
            right: 16px;
            top: 90px;
            justify-content: center;
            text-align: center;
            padding: 12px 16px;
            font-size: 0.85rem;
          }
        }
      `}</style>

      <div style={{ position: 'relative', zIndex: 1 }}>
        <Navbar 
          vista={vista} 
          setVista={setVista} 
          cantidadTotal={cantidadTotal} 
          setMostrarCarrito={setMostrarCarrito} 
          azulModerno={colorPrincipal} 
          productos={productosBase}
          onElegirProducto={(p: Producto) => {
            setCategoriaActiva('todos');
            setBusquedaTermino('');
            setVista('catalogo');
            setDestinoCatalogo({ tipo: 'producto', id: Number(p.id) });
          }}
          onVerTodos={(terminoBusqueda: string) => {
            setBusquedaTermino(terminoBusqueda);
            setVista('catalogo');
            const primero = productosBase.find(p =>
              p.nombre.toLowerCase().includes(terminoBusqueda.toLowerCase().trim()));
            setDestinoCatalogo(primero
              ? { tipo: 'producto', id: Number(primero.id) }
              : { tipo: 'grid' });
          }}
        />

        {branding.tema_activo && branding.mensaje_tema && (
          <div style={{
            backgroundColor: branding.color_primario,
            color: branding.color_secundario,
            textAlign: 'center',
            padding: '10px 16px',
            fontSize: '0.9rem',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.12em',
            borderBottom: '1px solid #111111'
          }}>
            {branding.mensaje_tema}
          </div>
        )}
        
        <div style={{ paddingTop: '120px' }}>
          
          {/* CINTA DE NOVEDADES MINIMALISTA */}
          {novedadesMarquee.length > 0 && (
            <div style={{ 
              backgroundColor: '#fafafa', 
              borderTop: '1px solid #e5e5e5',
              borderBottom: '1px solid #e5e5e5', 
              padding: '10px 0',
              overflow: 'hidden',
              display: 'flex',
              whiteSpace: 'nowrap'
            }}>
              <div className="novedades-marquee">
                {novedadesMarquee.map((p, index) => {
                  const colorAcento = COLORES_ANTARTIDA[index % COLORES_ANTARTIDA.length];
                  return (
                    <div 
                      key={`marquee-${p.id}-${index}`} 
                      className="marquee-item"
                      onClick={() => { setVista('catalogo'); setBusquedaTermino(p.nombre); }}
                    >
                      <span style={{
                        display: 'inline-block',
                        width: '8px',
                        height: '8px',
                        backgroundColor: colorAcento,
                        flexShrink: 0
                      }} />
                      <img
                        src={p.img}
                        alt={p.nombre}
                        style={{
                          width: '32px',
                          height: '32px',
                          objectFit: 'cover',
                          borderRadius: '0px',
                          border: '1px solid #d4d4d4'
                        }}
                      />
                      <span style={{ fontSize: '0.85rem', fontWeight: '700', color: '#111111', letterSpacing: '0.01em' }}>
                        {p.nombre}{' '}
                        <span style={{ fontWeight: '900', color: '#111111', marginLeft: '4px' }}>
                          ${p.precio.toLocaleString('es-AR')}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {vista === 'inicio' && (
            <div>
              {/* HERO EDITORIAL ESTILO LIBRERÍA ANTÁRTIDA */}
              <section style={{ 
                backgroundColor: '#ffffff',
                borderBottom: '1px solid #e5e5e5',
                padding: 'clamp(20px, 4vw, 40px) clamp(20px, 5vw, 64px)'
              }}>
                <div style={{ maxWidth: '1240px', margin: '0 auto' }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '40px',
                    flexWrap: 'wrap'
                  }}>
                    {/* Columna izquierda: texto */}
                    <div style={{ flex: 1, minWidth: 300 }}>
                      {/* 5 cuadros de color característicos del isotipo */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '18px' }}>
                        {COLORES_ANTARTIDA.map((hex) => (
                          <span
                            key={hex}
                            style={{
                              width: '12px',
                              height: '12px',
                              backgroundColor: hex,
                              display: 'inline-block'
                            }}
                          />
                        ))}
                      </div>

                      {/* Eyebrow tipográfico */}
                      <p style={{
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.22em',
                        color: '#525252',
                        margin: '0 0 18px 0'
                      }}>
                        Librería &amp; Papelería • Mendoza
                      </p>

                      {/* Titular principal */}
                      <h1 style={{
                        fontSize: 'clamp(2.8rem, 7vw, 5.4rem)',
                        fontWeight: 900,
                        lineHeight: 1.02,
                        letterSpacing: '-0.035em',
                        margin: '0 0 26px 0',
                        color: '#111111',
                        maxWidth: '880px'
                      }}>
                        Todo para leer, estudiar y crear.
                      </h1>

                      {/* Subtítulo descriptivo */}
                      <p style={{
                        fontSize: 'clamp(1.05rem, 2vw, 1.25rem)',
                        color: '#404040',
                        margin: '0 0 40px 0',
                        lineHeight: 1.55,
                        maxWidth: '680px',
                        fontWeight: 400
                      }}>
                        Todo en librería, escolares, papelería y envíos a todo el país.
                      </p>


                    </div>

                    {/* Columna derecha: logo grande */}
                    <div style={{
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '20px'
                    }}>
                      <img
                        src="/logo-antartida.png"
                        alt="Librería Antártida"
                        style={{
                          height: 'clamp(180px, 25vw, 280px)',
                          width: 'auto',
                          objectFit: 'contain'
                        }}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* SECCIÓN DE CATEGORÍAS CON SUBRAYADO DE COLOR ANTÁRTIDA */}
              {categoriasAdicionales.length > 0 && (
                <section style={{
                  padding: 'clamp(56px, 7vw, 88px) clamp(20px, 5vw, 64px)',
                  borderBottom: '1px solid #e5e5e5',
                  backgroundColor: '#ffffff'
                }}>
                  <div style={{ maxWidth: '1240px', margin: '0 auto' }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'flex-end',
                      justifyContent: 'space-between',
                      gap: '24px',
                      flexWrap: 'wrap',
                      marginBottom: '40px',
                      paddingBottom: '20px',
                      borderBottom: '1px solid #e5e5e5'
                    }}>
                      <div>
                        <span style={{
                          display: 'block',
                          color: '#525252',
                          fontSize: '0.78rem',
                          fontWeight: 800,
                          letterSpacing: '0.2em',
                          textTransform: 'uppercase',
                          marginBottom: '10px'
                        }}>
                          Catálogo Completo
                        </span>
                        <h2 style={{
                          fontSize: 'clamp(1.9rem, 3.5vw, 2.8rem)',
                          color: '#111111',
                          fontWeight: 900,
                          letterSpacing: '-0.025em',
                          margin: '0 0 8px 0',
                          lineHeight: 1.08
                        }}>
                          Explorá por categoría
                        </h2>
                        <p style={{ color: '#525252', fontSize: '0.98rem', margin: 0 }}>
                          Elegí una sección y encontrá todos los artículos disponibles.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => abrirCategoria('todos')}
                        className="antartida-btn-secondary"
                        style={{ padding: '12px 22px', fontSize: '0.82rem' }}
                      >
                        Ver todo el catálogo →
                      </button>
                    </div>

                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                      gap: '20px'
                    }}>
                      {categoriasAdicionales.map((categoria, idx) => {
                        const colorLinea = COLORES_ANTARTIDA[idx % COLORES_ANTARTIDA.length];
                        return (
                          <button
                            key={categoria.id}
                            type="button"
                            className="antartida-cat-card"
                            aria-label={`Ver categoría ${categoria.label}`}
                            onClick={() => abrirCategoria(categoria.id)}
                          >
                            <div style={{
                              width: '100%',
                              height: '135px',
                              backgroundColor: '#f5f5f5',
                              overflow: 'hidden',
                              borderBottom: '1px solid #eeeeee'
                            }}>
                              <img
                                src={categoria.imagen}
                                alt={categoria.label}
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  objectFit: 'cover',
                                  display: 'block'
                                }}
                              />
                            </div>
                            <div style={{
                              padding: '18px 18px 20px 18px',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              flex: 1
                            }}>
                              <div>
                                <span style={{
                                  display: 'block',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.12em',
                                  color: '#737373',
                                  marginBottom: '6px'
                                }}>
                                  {categoria.count} {categoria.count === 1 ? 'artículo' : 'artículos'}
                                </span>
                                <h3 style={{
                                  margin: '0 0 12px 0',
                                  fontSize: '1.02rem',
                                  fontWeight: 900,
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.04em',
                                  color: '#111111',
                                  lineHeight: 1.25
                                }}>
                                  {categoria.label}
                                </h3>
                              </div>
                              {/* Barra inferior de color estilo navegación Antártida */}
                              <div style={{
                                width: '100%',
                                height: '4px',
                                backgroundColor: colorLinea
                              }} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}

              {/* BLOQUES DE CONFIANZA Y SERVICIO */}
              <section style={{
                padding: 'clamp(48px, 6vw, 76px) clamp(20px, 5vw, 64px)',
                backgroundColor: '#fafafa',
                borderBottom: '1px solid #e5e5e5'
              }}>
                <div style={{
                  maxWidth: '1240px',
                  margin: '0 auto',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: '24px'
                }}>
                  <div className="antartida-feature-card" style={{ borderTop: `4px solid ${COLORES_ANTARTIDA[0]}` }}>
                    <FaTruck size={28} color="#111111" style={{ marginBottom: '18px' }} />
                    <h3 style={{ fontSize: '1.1rem', margin: '0 0 8px 0', color: '#111111', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Envíos a Todo el País
                    </h3>
                    <p style={{ fontSize: '0.95rem', color: '#525252', margin: 0, lineHeight: 1.5 }}>
                      Despachos seguros desde Mendoza hacia toda la región y el país.
                    </p>
                  </div>

                  <div className="antartida-feature-card" style={{ borderTop: `4px solid ${COLORES_ANTARTIDA[1]}` }}>
                    <FaPercent size={28} color="#111111" style={{ marginBottom: '18px' }} />
                    <h3 style={{ fontSize: '1.1rem', margin: '0 0 8px 0', color: '#111111', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Venta Mayorista
                    </h3>
                    <p style={{ fontSize: '0.95rem', color: '#525252', margin: 0, lineHeight: 1.5 }}>
                      Precios especiales para comercios, revendedores, oficinas y escuelas.
                    </p>
                  </div>

                  <div className="antartida-feature-card" style={{ borderTop: `4px solid ${COLORES_ANTARTIDA[4]}` }}>
                    <FaShieldAlt size={28} color="#111111" style={{ marginBottom: '18px' }} />
                    <h3 style={{ fontSize: '1.1rem', margin: '0 0 8px 0', color: '#111111', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Calidad Original
                    </h3>
                    <p style={{ fontSize: '0.95rem', color: '#525252', margin: 0, lineHeight: 1.5 }}>
                      Seleccionamos personalmente cada artículo y marca de primera línea.
                    </p>
                  </div>
                </div>
              </section>
            </div>
          )}

          {vista === 'catalogo' && (
            <CatalogoView 
              cantidadTotal={cantidadTotal} 
              setMostrarCarrito={setMostrarCarrito} 
              productosFiltrados={productosFiltrados} 
              productosPaginados={productosPaginados} 
              busquedaTermino={busquedaTermino} 
              setBusquedaTermino={setBusquedaTermino} 
              categoriaActiva={categoriaActiva} 
              setCategoriaActiva={setCategoriaActiva} 
              paginaActual={paginaActual} 
              setPaginaActual={setPaginaActual} 
              totalPaginas={totalPaginas} 
              agregarAlCarrito={agregarAlCarrito} 
              azulModerno={colorPrincipal} 
              carrito={carrito} 
              setCantidadEnCarrito={setCantidadEnCarrito} 
              destinoCatalogo={destinoCatalogo}
              onConsumidoDestino={() => setDestinoCatalogo(null)}
            />
          )}

          {vista === 'nosotros' && (
            <NosotrosView azulModerno={colorPrincipal} />
          )}

          {vista === 'contacto' && (
            <ContactoView azulModerno={colorPrincipal} />
          )}

          {/* SECCIÓN DE UBICACIÓN EN MENDOZA */}
          <section style={{ padding: 'clamp(48px, 6vw, 76px) clamp(20px, 5vw, 64px)', backgroundColor: '#ffffff' }}>
            <div style={{
              maxWidth: '1240px',
              margin: '0 auto',
              backgroundColor: '#ffffff',
              border: '1.5px solid #111111',
              borderRadius: '0px',
              padding: 'clamp(24px, 4vw, 44px)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: '32px',
              alignItems: 'center'
            }}>
              <div>
                <div style={{ display: 'flex', gap: '5px', marginBottom: '14px' }}>
                  {COLORES_ANTARTIDA.map((hex) => (
                    <span key={hex} style={{ width: '10px', height: '10px', backgroundColor: hex, display: 'inline-block' }} />
                  ))}
                </div>
                <span style={{
                  display: 'block',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  letterSpacing: '0.2em',
                  textTransform: 'uppercase',
                  color: '#525252',
                  marginBottom: '8px'
                }}>
                  Local Comercial
                </span>
                <h2 style={{
                  fontSize: 'clamp(1.8rem, 3.5vw, 2.5rem)',
                  fontWeight: 900,
                  letterSpacing: '-0.025em',
                  margin: '0 0 22px 0',
                  color: '#111111'
                }}>
                  Visitanos en Mendoza
                </h2>
                <p style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '14px 0', fontSize: '1rem', color: '#262626', fontWeight: 500 }}>
                  <FaMapMarkerAlt color="#111111" size={18} /> Pasaje San Martín - Av. San Martín 1136 Local 48, Mendoza.
                </p>
                <p style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '14px 0', fontSize: '1rem', color: '#262626', fontWeight: 500 }}>
                  <FaClock color="#111111" size={18} /> Lunes a Viernes: 09:00 a 19:00 hs
                </p>
                <p style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '14px 0', fontSize: '1rem', color: '#262626', fontWeight: 500 }}>
                  <FaPhoneAlt color="#111111" size={18} /> Atención comercial personalizada
                </p>
              </div>
              <div style={{ height: '300px', borderRadius: '0px', overflow: 'hidden', border: '1.5px solid #111111' }}>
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
          </section>

          <WhatsAppChat />

          <footer style={{
            textAlign: 'center',
            padding: '32px 5%',
            color: '#525252',
            fontSize: '0.82rem',
            fontWeight: 600,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            borderTop: '1px solid #e5e5e5',
            backgroundColor: '#fafafa'
          }}>
            © 2026 Librería Antártida — Mendoza, Argentina. Todos los derechos reservados.
          </footer>
        </div>
      </div>

      {mostrarCarrito && (
        <CartSidebar 
          carrito={carrito} 
          setMostrarCarrito={setMostrarCarrito} 
          modificarCantidad={modificarCantidad} 
          totalCarrito={totalCarrito} 
          finalizarCompraWhatsApp={finalizarCompraWhatsApp} 
          azulModerno={colorPrincipal} 
          metodoEnvio={metodoEnvio}
          setMetodoEnvio={setMetodoEnvio}
          direccion={direccion}
          setDireccion={setDireccion}
          vaciarCarrito={() => setCarrito([])}
        />
      )}

      {notificacion && (
        <div className="notificacion-toast">
          <FaCheckCircle color="#16a34a" size={18} /> {notificacion}
        </div>
      )}
    </div>
  );
}