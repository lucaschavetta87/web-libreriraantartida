"use client";
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { FaShoppingCart, FaArrowLeft, FaFilter, FaCheck } from 'react-icons/fa';
import { supabase } from '../lib/supabase';
// Entrada escalonada al hacer scroll (React Bits + GSAP). Solo se usa en el
// catálogo: la portada no se anima.
import AnimatedContentRaw from './AnimatedContent.jsx';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

// AnimatedContent viene en JS plano (código original de React Bits): TypeScript
// infiere mal sus props opcionales, así que lo usamos sin tipar.
const AnimatedContent = AnimatedContentRaw as any;

const COLORES_PASTEL = ['#1e3a8a', '#1d4ed8', '#2563eb', '#3b82f6', '#60a5fa'];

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
  categoria: string;
  subcategoria?: string;
  subsubcategoria?: string;
  descripcion?: string;
  ventas?: number;
  variedades?: Variedad[];
  sin_stock?: boolean;
}

interface ItemCarrito {
  producto: Producto;
  cantidad: number;
  variedad?: Variedad | null;
}

type Orden = 'carpeta' | 'novedades' | 'mas_vendidos' | 'menor_precio' | 'mayor_precio';

interface CatalogoViewProps {
  productosFiltrados: Producto[];
  productosPaginados: Producto[];
  busquedaTermino: string;
  setBusquedaTermino: (v: string) => void;
  categoriaActiva: string;
  setCategoriaActiva: (cat: string) => void;
  paginaActual: number;
  setPaginaActual: (pag: number) => void;
  totalPaginas: number;
  agregarAlCarrito: (p: Producto, cantidad?: number, variedad?: Variedad | null) => void;
  cantidadTotal: number;
  setMostrarCarrito: (mostrar: boolean) => void;
  azulModerno: string;
  novedades?: Producto[];
  carrito: ItemCarrito[];
  setCantidadEnCarrito: (p: Producto, cantidad: number, variedad?: Variedad | null) => void;
  /**
   * Intención de posicionamiento al entrar al catálogo. Antes el buscador
   * abría la ficha del producto (productoDesdeBuscador); ahora se quiere dejar
   * la pantalla parada sobre la TARJETA, que es donde se ven nombre, precio y
   * "Agregar al carrito", manteniendo el resto de la grilla a la vista.
   * `grid` = bajar hasta el arranque de los productos (tocar una categoría).
   */
  destinoCatalogo?: DestinoCatalogo | null;
  onConsumidoDestino?: () => void;
}

/** A dónde hay que dejar la vista al entrar al catálogo. */
export type DestinoCatalogo =
  | { tipo: 'producto'; id: number }
  | { tipo: 'grid' };

// Fallback: se usa solo si la tabla `categorias` todavía está vacía.
const CATEGORIAS_FALLBACK = [
  { id: 'aromanza', label: 'Aromanza' },
  { id: 'sagrada_madre', label: 'Sagrada Madre' },
  { id: 'ganesha', label: 'Aromas Ganesha' },
  { id: 'iluminarte', label: 'Iluminarte' }
];


const SIN_SUB = '__sin__';
const PRODUCTOS_POR_PAGINA = 40;

// Clave única de una carpeta del árbol: categoría | subcategoría | sub-sub.
// Sirve para saber cuáles están apagadas con el ojito de la gestión.
const claveCarpeta = (...partes: (string | null | undefined)[]) =>
  partes.filter(p => p !== null && p !== undefined && String(p) !== '').join('|').toLowerCase();

const capitalizar = (t: string) => t.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1));
const cmpTexto = (a: any, b: any) => String(a || '').localeCompare(String(b || ''), 'es', { numeric: true, sensitivity: 'base' });

export default function CatalogoView({ productosFiltrados, productosPaginados, busquedaTermino, setBusquedaTermino, categoriaActiva, setCategoriaActiva, paginaActual, setPaginaActual, totalPaginas, agregarAlCarrito, cantidadTotal, setMostrarCarrito, azulModerno, novedades, carrito, setCantidadEnCarrito, destinoCatalogo, onConsumidoDestino }: CatalogoViewProps) {
  
  const [productoSeleccionado, setProductoSeleccionado] = useState<Producto | null>(null);
  const [cantidadesVariedades, setCantidadesVariedades] = useState<Record<string, number>>({});
  const [subcategoriaActiva, setSubcategoriaActiva] = useState<string>('todos');
  const [subsubcategoriaActiva, setSubsubcategoriaActiva] = useState<string>('todos');
  const [ordenFiltro, setOrdenFiltro] = useState<Orden>('carpeta');

  const [categorias, setCategorias] = useState<{ id: string; label: string; orden?: number | null }[]>([]);
  const [subcategoriasDB, setSubcategoriasDB] = useState<{ id: any; categoria: string; nombre: string }[]>([]);
  const [subsubcategoriasDB, setSubsubcategoriasDB] = useState<{ id: string | number; categoria: string; subcategoria: string; nombre: string }[]>([]);
  // Carpetas apagadas con el ojito del sistema de gestión: no aparecen en el
  // árbol ni en los filtros de la web.
  const [carpetasOcultas, setCarpetasOcultas] = useState<Set<string>>(new Set());
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({});


  const [aviso, setAviso] = useState('');
  const avisoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [imagenDetalle, setImagenDetalle] = useState<string | null>(null);
  const scrollRef = useRef<number>(0);
  const mainRef = useRef<HTMLElement | null>(null);

  const volverAlCatalogo = () => {
    setProductoSeleccionado(null);
    setImagenDetalle(null);
    window.scrollTo({ top: scrollRef.current, behavior: 'auto' });
  };

  // Al tocar un filtro (categoría, subcategoría, marca o búsqueda) mientras hay un producto abierto,
  // cierra el detalle y muestra la lista con el filtro aplicado (sin restaurar el scroll viejo)
  const navegarCatalogo = () => {
    setProductoSeleccionado(null);
    setImagenDetalle(null);
  };

  // Deja la vista parada sobre un elemento, por debajo de la barra fija.
  // Se re-apunta en cada frame hasta llegar (o por un máximo): al cambiar la
  // vista el DOM se repinta y GSAP ScrollTrigger (de los AnimatedContent)
  // refresca y recoloca el scroll, cortando el desplazamiento en curso y
  // dejando la página a medias.
  const scrollAElemento = (destino: HTMLElement) => {
    const limite = Date.now() + 2200;
    const afirmar = () => {
      // Se vuelve a MEDIR en cada frame en vez de calcular la posición una sola
      // vez: el layout sigue moviéndose después (imágenes lazy que cargan,
      // grupos por carpeta que se rearman al aplicar el filtro) y un destino
      // calculado al principio queda viejo, dejando el producto tapado por la
      // barra o por encima de ella.
      // Posición de LAYOUT (no la visual): los wrappers de AnimatedContent
      // traen un transform inicial (translateY) que infla
      // getBoundingClientRect() y correría el destino. offsetTop lo ignora.
      let abs = 0;
      for (let n: HTMLElement | null = destino; n; n = n.offsetParent as HTMLElement | null) abs += n.offsetTop;
      const barra = document.querySelector('.barra-india') as HTMLElement | null;
      const abajoBarra = barra ? barra.getBoundingClientRect().bottom : 84;
      const y = Math.max(0, abs - (abajoBarra + 16));

      if (Date.now() > limite || Math.abs(window.scrollY - y) <= 4) return;
      window.scrollTo({ top: y, behavior: 'smooth' });
      requestAnimationFrame(afirmar);
    };
    requestAnimationFrame(afirmar);
  };

  // Baja hasta los productos cuando cambia un filtro (categoría, subcategoría…).
  // En móvil los productos quedan muy abajo (brand cards y filtros apilados), así
  // que hay que llevar la vista hasta el grid: antes se saltaba a una posición
  // fija (200) y la pantalla quedaba "pegada" arriba sin mostrar nada.
  // Se espera un tick para medir DESPUÉS del re-render (el grid cambia de lugar).
  const irALosProductos = () => {
    setTimeout(() => {
      const grid = document.querySelector('.grid-productos') as HTMLElement | null;
      const destino = grid || mainRef.current;
      if (!destino) return;
      scrollAElemento(destino);
    }, 120);
  };


 
  useEffect(() => {
    const cargarDatos = async () => {
      try {
        const { data: catData } = await supabase.from('categorias').select('*');
        if (catData && catData.length > 0) setCategorias(catData);
        const { data: subData } = await supabase.from('subcategorias').select('*');
        if (subData) setSubcategoriasDB(subData);
        const { data: subsubData } = await supabase.from('subsubcategorias').select('*');
        if (subsubData) setSubsubcategoriasDB(subsubData);

        // El ojito guarda la visibilidad en `visible_web`; si esa columna todavía
        // no existe en la base, no hay nada oculto y se muestra todo como siempre.
        const ocultas = new Set<string>();
        (catData || []).filter((c: any) => c?.visible_web === false)
          .forEach((c: any) => ocultas.add(claveCarpeta(String(c.id).toLowerCase())));
        (subData || []).filter((s: any) => s?.visible_web === false)
          .forEach((s: any) => ocultas.add(claveCarpeta(String(s.categoria).toLowerCase(), String(s.nombre || '').trim().toLowerCase())));
        (subsubData || []).filter((s: any) => s?.visible_web === false)
          .forEach((s: any) => ocultas.add(claveCarpeta(
            String(s.categoria).toLowerCase(),
            String(s.subcategoria || '').toLowerCase(),
            String(s.nombre || '').trim().toLowerCase()
          )));
        setCarpetasOcultas(ocultas);
      } catch (err) { console.error('Error cargando estructura de categorías:', err); }
    };
    cargarDatos();
  }, []);

  useEffect(() => {
    if (!productoSeleccionado) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProductoSeleccionado(null);
        setImagenDetalle(null);
        window.scrollTo({ top: scrollRef.current, behavior: 'auto' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [productoSeleccionado]);

  // Los productos llegan de Supabase después del primer render, así que la
  // página crece cuando ya había triggers de scroll midiendo posiciones old.
  // Con este refresco ScrollTrigger vuelve a calcular dónde cae cada bloque.
  useEffect(() => {
    const t = setTimeout(() => ScrollTrigger.refresh(), 250);
    return () => clearTimeout(t);
  }, [productosFiltrados.length, paginaActual, categoriaActiva, busquedaTermino]);

  const conteosGlobales = useMemo(() => {
    const m: Record<string, { total: number; subs: Record<string, number>; sin: number; hijos: Record<string, Record<string, number>> }> = {};
    productosFiltrados.forEach(p => {
      const cat = (p.categoria || '').toLowerCase().trim();
      if (!cat) return;
      if (!m[cat]) m[cat] = { total: 0, subs: {}, sin: 0, hijos: {} };
      m[cat].total++;
      const sub = (p.subcategoria || '').toLowerCase().trim();
      if (sub) {
        m[cat].subs[sub] = (m[cat].subs[sub] || 0) + 1;
        const subsub = (p.subsubcategoria || '').toLowerCase().trim();
        if (subsub) {
          if (!m[cat].hijos[sub]) m[cat].hijos[sub] = {};
          m[cat].hijos[sub][subsub] = (m[cat].hijos[sub][subsub] || 0) + 1;
        }
      }
      else { m[cat].sin++; }
    });
    return m;
  }, [productosFiltrados]);

  // Categorías visibles para el cliente: todas las de la tabla (o del fallback)
  // que el ojito de la gestión no haya apagado, ordenadas por `orden` y label.
  const categoriasVisibles = useMemo(() => {
    const visibles = categorias.filter((c: any) => !carpetasOcultas.has(claveCarpeta(String(c.id).toLowerCase())));
    return [...visibles].sort((a: any, b: any) => {
      const oa = Number(a.orden) || 0;
      const ob = Number(b.orden) || 0;
      if (oa !== ob) return oa - ob;
      return String(a.label || '').localeCompare(String(b.label || ''), 'es', { sensitivity: 'base', numeric: true });
    });
  }, [categorias, carpetasOcultas]);

  // Cuadros de acceso rápido de arriba del catálogo: "Todo el catálogo" + las
  // categorías. Una sola jerarquía, sin marcas ni categorías adicionales.
  const categoriasDestacadas = useMemo(() => {
    const EN_FABRICA: Record<string, { nombre: string; descripcion: string }> = {
      aromanza: { nombre: 'AROMANZA', descripcion: 'Sahumerios y esencias' },
      sagrada_madre: { nombre: 'SAGRADA MADRE', descripcion: 'Sahumerios ecológicos' },
      ganesha: { nombre: 'AROMAS GANESHA', descripcion: 'Premium' },
      iluminarte: { nombre: 'ILUMINARTE', descripcion: 'Velas y fanales' }
    };
    const lista = categoriasVisibles.map((c: any) => {
      const id = String(c.id).toLowerCase();
      const deFabrica = EN_FABRICA[id];
      return {
        id,
        nombre: String(c.label || c.nombre || capitalizar(String(c.id).replace(/_/g, ' '))).toUpperCase(),
        imagen: String(c.imagen_url || '').trim(),
        descripcion: deFabrica?.descripcion || ''
      };
    });
    return [{ id: 'todos', nombre: 'TODOS LOS PRODUCTOS', imagen: '', descripcion: 'Catálogo completo' }, ...lista];
  }, [categoriasVisibles]);

  const subsDe = (catId: string) => {
    const mapa = new Map<string, string>();
    subcategoriasDB
      .filter(s => String(s.categoria).toLowerCase() === catId)
      .filter(s => !carpetasOcultas.has(claveCarpeta(catId, String(s.nombre || '').trim().toLowerCase())))
      .forEach(s => mapa.set(String(s.nombre).trim().toLowerCase(), String(s.nombre).trim()));
    Object.keys(conteosGlobales[catId]?.subs || {}).forEach(k => {
      if (carpetasOcultas.has(claveCarpeta(catId, k))) return;
      if (!mapa.has(k)) mapa.set(k, capitalizar(k));
    });
    return Array.from(mapa.entries()).map(([key, label]) => ({ key, label, count: conteosGlobales[catId]?.subs[key] || 0 })).sort((a, b) => cmpTexto(a.label, b.label));
  };

  const subsubsDe = (catId: string, subKey: string) => {
    const mapa = new Map<string, string>();
    subsubcategoriasDB
      .filter(s => String(s.categoria).toLowerCase() === catId && String(s.subcategoria).toLowerCase() === subKey)
      .filter(s => !carpetasOcultas.has(claveCarpeta(catId, subKey, String(s.nombre || '').trim().toLowerCase())))
      .forEach(s => mapa.set(String(s.nombre).trim().toLowerCase(), String(s.nombre).trim()));
    Object.keys(conteosGlobales[catId]?.hijos?.[subKey] || {}).forEach(k => {
      if (carpetasOcultas.has(claveCarpeta(catId, subKey, k))) return;
      if (!mapa.has(k)) mapa.set(k, capitalizar(k));
    });
    return Array.from(mapa.entries()).map(([key, label]) => ({ key, label, count: conteosGlobales[catId]?.hijos?.[subKey]?.[key] || 0 })).sort((a, b) => cmpTexto(a.label, b.label));
  };

  const productosDeCategoria = useMemo(() => {
    return categoriaActiva === 'todos' ? productosFiltrados : productosFiltrados.filter(p => p.categoria?.toLowerCase() === categoriaActiva.toLowerCase());
  }, [productosFiltrados, categoriaActiva]);

  const subcategoriasVisualesConConteo = useMemo(() => {
    if (categoriaActiva === 'todos') return [];
    return subsDe(categoriaActiva).filter(s => s.count > 0).map(s => ({
        ...s,
        imagen: productosDeCategoria.find(p => (p.subcategoria || '').trim().toLowerCase() === s.key && p.img)?.img || ''
      }));
  }, [conteosGlobales, categoriaActiva, subcategoriasDB, productosDeCategoria]);

  const subsubVisualesConConteo = useMemo(() => {
    if (categoriaActiva === 'todos' || subcategoriaActiva === 'todos' || subcategoriaActiva === SIN_SUB) return [];
    const productosDeSub = productosDeCategoria.filter(p => (p.subcategoria || '').trim().toLowerCase() === subcategoriaActiva.toLowerCase());
    return subsubsDe(categoriaActiva, subcategoriaActiva).filter(s => s.count > 0).map(s => ({
        ...s,
        imagen: productosDeSub.find(p => (p.subsubcategoria || '').trim().toLowerCase() === s.key && p.img)?.img || ''
      }));
  }, [conteosGlobales, categoriaActiva, subcategoriaActiva, subsubcategoriasDB, productosDeCategoria]);

  const totalSubcategoriaActiva = conteosGlobales[categoriaActiva]?.subs?.[subcategoriaActiva] || 0;

  useEffect(() => {
    setPaginaActual(1);
  }, [categoriaActiva, subcategoriaActiva, subsubcategoriaActiva, busquedaTermino, ordenFiltro, setPaginaActual]);

  const productosFinales = useMemo(() => {
    let filtrados = subcategoriaActiva === 'todos' ? productosDeCategoria : productosDeCategoria.filter(p => {
          const sub = p.subcategoria?.trim().toLowerCase();
          if (subcategoriaActiva === SIN_SUB) return !sub;
          return sub === subcategoriaActiva.toLowerCase();
        });

    if (subsubcategoriaActiva !== 'todos') {
      filtrados = filtrados.filter(p => (p.subsubcategoria || '').trim().toLowerCase() === subsubcategoriaActiva.toLowerCase());
    }

    return [...filtrados].sort((a, b) => {
      if (ordenFiltro === 'mas_vendidos') return (b.ventas || 0) - (a.ventas || 0);
      if (ordenFiltro === 'menor_precio') return a.precio - b.precio;
      if (ordenFiltro === 'mayor_precio') return b.precio - a.precio;
      if (ordenFiltro === 'novedades') return (Number(b.id) || 0) - (Number(a.id) || 0);
      const catCmp = cmpTexto(a.categoria, b.categoria);
      if (catCmp !== 0) return catCmp;
      const sinA = (a.subcategoria || '').trim() ? 0 : 1;
      const sinB = (b.subcategoria || '').trim() ? 0 : 1;
      if (sinA !== sinB) return sinA - sinB;
      return cmpTexto(a.subcategoria, b.subcategoria) || cmpTexto(a.subsubcategoria, b.subsubcategoria) || cmpTexto(a.nombre, b.nombre);
    });
  }, [productosDeCategoria, subcategoriaActiva, subsubcategoriaActiva, categoriaActiva, ordenFiltro]);

  const paginasTotalesCalculadas = Math.ceil(productosFinales.length / PRODUCTOS_POR_PAGINA) || 1;

  const productosPaginadosLocal = useMemo(() => {
    const inicio = (paginaActual - 1) * PRODUCTOS_POR_PAGINA;
    return productosFinales.slice(inicio, inicio + PRODUCTOS_POR_PAGINA);
  }, [productosFinales, paginaActual]);

  const grupos = useMemo(() => {
    if (!(ordenFiltro === 'carpeta' && categoriaActiva !== 'todos' && subcategoriaActiva !== SIN_SUB)) return null;
    const esNivelSub = subcategoriaActiva !== 'todos';
    const etiquetas = new Map((esNivelSub ? subsubsDe(categoriaActiva, subcategoriaActiva) : subsDe(categoriaActiva)).map(s => [s.key, s.label]));
    const m = new Map<string, Producto[]>();
    productosPaginadosLocal.forEach(p => {
      const k = esNivelSub
        ? ((p.subsubcategoria || '').trim().toLowerCase() || SIN_SUB)
        : ((p.subcategoria || '').trim().toLowerCase() || SIN_SUB);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(p);
    });
    if (m.size < 2) return null;
    return Array.from(m.entries()).map(([k, items]) => ({
      key: k,
      titulo: k === SIN_SUB ? 'Otros productos' : (etiquetas.get(k) || capitalizar(k)),
      items
    }));
  }, [productosPaginadosLocal, ordenFiltro, categoriaActiva, subcategoriaActiva, subcategoriasDB, subsubcategoriasDB]);

  // Deja la pantalla parada sobre la TARJETA de un producto concreto: la que
  // muestra nombre, precio y "Agregar al carrito". Es lo que se usa al entrar al
  // catálogo desde el buscador o desde un producto de la portada.
  const irAProducto = (productoId: number) => {
    const idx = productosFinales.findIndex(p => Number(p.id) === Number(productoId));
    // Si el producto no está entre los filtrados (el término de búsqueda puede
    // no alcanzarlo) no hay nada que apuntar: se baja al grid, que siempre está.
    if (idx < 0) { irALosProductos(); return; }

    // Si cae en una página posterior, se cambia primero y se mide después.
    const pagina = Math.floor(idx / PRODUCTOS_POR_PAGINA) + 1;
    if (pagina !== paginaActual) setPaginaActual(pagina);

    // La tarjeta puede tardar en existir: recién se montó la vista, capaz de
    // cambiar de página, y los AnimatedContent renderizan con rAF. Se reintenta
    // en cada frame hasta que aparezca.
    const limite = Date.now() + 1500;
    const buscar = () => {
      const card = document.querySelector(`[data-producto-id="${productoId}"]`) as HTMLElement | null;
      if (!card) {
        if (Date.now() > limite) { irALosProductos(); return; }
        requestAnimationFrame(buscar);
        return;
      }
      scrollAElemento(card);
    };
    requestAnimationFrame(buscar);
  };

  // Al entrar al catálogo desde afuera (buscador, categoría o producto de la
  // portada) se posiciona la vista: sobre la tarjeta del producto pedido, o
  // en el arranque de la grilla. La intención se consume y se anula para que no
  // se repita en cada render.
  useEffect(() => {
    if (!destinoCatalogo) return;
    if (destinoCatalogo.tipo === 'producto') {
      irAProducto(destinoCatalogo.id);
    } else {
      irALosProductos();
    }
    onConsumidoDestino?.();
  }, [destinoCatalogo]);

  const abrirModalProducto = (p: Producto) => {
    scrollRef.current = window.scrollY;
    setProductoSeleccionado(p);
    setImagenDetalle(null);

    // MEMORIA: inicializar las cantidades con lo que ya hay en el carrito (no sumar duplicados)
    const cantidadEnCarrito = (variedadId?: string) =>
      carrito
        .filter(item => Number(item.producto.id) === Number(p.id) && (variedadId !== undefined ? item.variedad?.id === variedadId : !item.variedad))
        .reduce((acc, item) => acc + item.cantidad, 0);

    const iniciales: Record<string, number> = {};
    if (p.variedades && p.variedades.length > 0) {
      p.variedades.forEach(v => { iniciales[v.id] = cantidadEnCarrito(v.id) || 1; });
    } else {
      iniciales['general'] = cantidadEnCarrito() || 1;
    }
    setCantidadesVariedades(iniciales);

    setTimeout(() => mainRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const cambiarCantidadVariedad = (id: string, delta: number) => {
    setCantidadesVariedades(prev => {
      const actual = prev[id] || 1;
      const nuevo = Math.max(1, Math.min(99, actual + delta));
      return { ...prev, [id]: nuevo };
    });
  };

  const agregar = (p: Producto, cantidad: number, variedad?: Variedad | null) => {
    agregarAlCarrito(p, cantidad, variedad ?? null);
    setAviso(`${cantidad} × ${p.nombre}${variedad ? ` (${variedad.nombre})` : ''} agregado al carrito`);
    if (avisoTimer.current) clearTimeout(avisoTimer.current);
    avisoTimer.current = setTimeout(() => setAviso(''), 2200);
  };

  // En el detalle: establece la cantidad exacta (no acumula), evitando duplicados
  const agregarDesdeDetalle = (p: Producto, cantidad: number, variedad?: Variedad | null) => {
    const yaExiste = carrito.some(item => Number(item.producto.id) === Number(p.id) && item.variedad?.id === variedad?.id);
    setCantidadEnCarrito(p, cantidad, variedad ?? null);
    setAviso(`${cantidad} × ${p.nombre}${variedad ? ` (${variedad.nombre})` : ''} ${yaExiste ? 'cantidad actualizada en el carrito' : 'agregado al carrito'}`);
    if (avisoTimer.current) clearTimeout(avisoTimer.current);
    avisoTimer.current = setTimeout(() => setAviso(''), 2200);
  };

  const relacionadosSeleccionado = useMemo(() => {
    if (!productoSeleccionado) return [];
    return productosDeCategoria
      .filter(p => Number(p.id) !== Number(productoSeleccionado.id))
      .slice(0, 4);
  }, [productoSeleccionado, productosDeCategoria]);

  const toggleCarpeta = (catId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAbiertas(prev => ({ ...prev, [catId]: !prev[catId] }));
  };

  const manejarSeleccionCategoria = (catId: string) => {
    navegarCatalogo();
    setCategoriaActiva(catId);
    setSubcategoriaActiva('todos');
    setSubsubcategoriaActiva('todos');
    // Si veníamos buscando algo, al elegir otra categoría la búsqueda se va:
    // si no, el usuario cree que esa categoría no tiene lo que buscaba.
    setBusquedaTermino('');
    if (catId !== 'todos') setAbiertas(prev => ({ ...prev, [catId]: true }));
    irALosProductos();
  };

  // Vuelve el catálogo a su estado inicial (sin búsqueda ni filtros).
  const limpiarFiltros = () => {
    navegarCatalogo();
    setCategoriaActiva('todos');
    setSubcategoriaActiva('todos');
    setSubsubcategoriaActiva('todos');
    setBusquedaTermino('');
    setOrdenFiltro('carpeta');
    setPaginaActual(1);
    irALosProductos();
  };

  const manejarSeleccionSubcategoria = (catId: string, subId: string) => {
    navegarCatalogo();
    setCategoriaActiva(catId);
    setSubcategoriaActiva(subId);
    setSubsubcategoriaActiva('todos');
    irALosProductos();
  };

  const manejarSeleccionSubsubcategoria = (catId: string, subId: string, subsubId: string) => {
    navegarCatalogo();
    setCategoriaActiva(catId);
    setSubcategoriaActiva(subId);
    setSubsubcategoriaActiva(subsubId);
    irALosProductos();
  };

  const baseFila = (activa: boolean): React.CSSProperties => ({ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', borderRadius: '12px', cursor: 'pointer', backgroundColor: activa ? `${azulModerno}12` : 'transparent', color: activa ? azulModerno : '#4b5563', fontWeight: activa ? 800 : 600, fontSize: '0.9rem', userSelect: 'none', transition: 'all 0.2s', marginBottom: '2px' });

  const renderCarpetaSidebar = (cat: any) => {
    const catId = String(cat.id).toLowerCase();
    const info = conteosGlobales[catId] || { total: 0, subs: {}, sin: 0, hijos: {} };
    const estaAbierta = abiertas[catId];
    const esCatActiva = categoriaActiva === catId && subcategoriaActiva === 'todos';
    const subcarpetas = subsDe(catId).filter(s => s.count > 0);

    return (
      <div key={catId}>
        <div style={{ ...baseFila(esCatActiva), border: esCatActiva ? `1px solid ${azulModerno}30` : '1px solid transparent' }} onClick={() => manejarSeleccionCategoria(catId)} onMouseEnter={(e) => { if (!esCatActiva) e.currentTarget.style.backgroundColor = '#f9fafb'; }} onMouseLeave={(e) => { if (!esCatActiva) e.currentTarget.style.backgroundColor = 'transparent'; }}>
          <span onClick={(e) => toggleCarpeta(catId, e)} style={{ width: '16px', display: 'flex', justifyContent: 'center', color: '#9ca3af', fontSize: '0.7rem', visibility: subcarpetas.length > 0 ? 'visible' : 'hidden' }}>{estaAbierta ? '▼' : '▶'}</span>
          <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: esCatActiva ? azulModerno : '#cbd5e1', flexShrink: 0, transition: 'all 0.2s' }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat.label}</span>
          {info.total > 0 && <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: '#9ca3af', fontWeight: 700 }}>{info.total}</span>}
        </div>
        
        {estaAbierta && subcarpetas.length > 0 && (
          <div style={{ marginLeft: '24px', borderLeft: '2px solid #f3f4f6', paddingLeft: '12px', marginTop: '4px', marginBottom: '10px', display: 'flex', flexDirection: 'column' }}>
            {subcarpetas.map((sub) => {
              const esSubActiva = categoriaActiva === catId && subcategoriaActiva === sub.key && subsubcategoriaActiva === 'todos';
              const hijos = subsubsDe(catId, sub.key).filter(h => h.count > 0);
              return (
                <div key={sub.key}>
                  <div style={{ ...baseFila(esSubActiva), fontSize: '0.86rem', padding: '8px 12px' }} onClick={() => manejarSeleccionSubcategoria(catId, sub.key)} onMouseEnter={(e) => { if (!esSubActiva) e.currentTarget.style.color = azulModerno; }} onMouseLeave={(e) => { if (!esSubActiva) e.currentTarget.style.color = '#4b5563'; }}>
                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: esSubActiva ? azulModerno : 'transparent', border: esSubActiva ? 'none' : '1px solid #cbd5e1', flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub.label}</span>
                    <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: '#9ca3af', fontWeight: 700 }}>{sub.count}</span>
                  </div>
                  {hijos.length > 0 && (
                    <div style={{ marginLeft: '20px', borderLeft: '2px solid #f3f4f6', paddingLeft: '12px', marginTop: '2px', marginBottom: '6px', display: 'flex', flexDirection: 'column' }}>
                      {hijos.map((hijo) => {
                        const esHijoActivo = categoriaActiva === catId && subcategoriaActiva === sub.key && subsubcategoriaActiva === hijo.key;
                        return (
                          <div key={hijo.key} style={{ ...baseFila(esHijoActivo), fontSize: '0.82rem', padding: '7px 12px' }} onClick={() => manejarSeleccionSubsubcategoria(catId, sub.key, hijo.key)} onMouseEnter={(e) => { if (!esHijoActivo) e.currentTarget.style.color = azulModerno; }} onMouseLeave={(e) => { if (!esHijoActivo) e.currentTarget.style.color = '#4b5563'; }}>
                            <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: esHijoActivo ? azulModerno : 'transparent', border: esHijoActivo ? 'none' : '1px solid #cbd5e1', flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{hijo.label}</span>
                            <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: '#9ca3af', fontWeight: 700 }}>{hijo.count}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )
            })}
            {info.sin > 0 && (
              <div style={{ ...baseFila(categoriaActiva === catId && subcategoriaActiva === SIN_SUB), fontSize: '0.86rem', padding: '8px 12px', fontStyle: 'italic' }} onClick={() => manejarSeleccionSubcategoria(catId, SIN_SUB)}>
                <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: (categoriaActiva === catId && subcategoriaActiva === SIN_SUB) ? azulModerno : 'transparent', border: (categoriaActiva === catId && subcategoriaActiva === SIN_SUB) ? 'none' : '1px solid #cbd5e1', flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Otros</span>
                <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: '#9ca3af', fontWeight: 700 }}>{info.sin}</span>
              </div>
            )}
          </div>
        )}
      </div>
    )
  };

  const nombreCategoriaActiva = categoriaActiva === 'todos' ? '' : capitalizar(categoriaActiva.replace(/_/g, ' '));
  const etiquetaCategoriaActiva = categorias.find(c => String(c.id).toLowerCase() === categoriaActiva.toLowerCase())?.label || nombreCategoriaActiva;

  return (
    <section style={{ padding: '40px clamp(16px, 1.6vw, 24px) 100px', margin: '0 auto' }}>
      
      <style>{`
        .grid-marcas { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin-bottom: 40px; }
        .card-marca { position: relative; height: 160px; border-radius: 16px; overflow: hidden; cursor: pointer; border: 2px solid transparent; transition: all 0.3s ease; display: flex; flex-direction: column; justify-content: flex-end; padding: 15px; box-sizing: border-box; background-size: cover; background-position: center; box-shadow: 0 4px 10px rgba(0,0,0,0.05); }
        .card-marca::before { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(255,255,255,0.1) 0%, rgba(0,0,0,0.5) 100%); z-index: 1; }
        .card-marca > * { position: relative; z-index: 2; }
        .card-marca:hover { transform: translateY(-4px); box-shadow: 0 10px 25px rgba(217, 119, 6, 0.2); border-color: ${azulModerno}; }
        .card-marca.activa { border-color: ${azulModerno}; box-shadow: 0 0 0 2px ${azulModerno}40; }

        .layout-catalogo { display: flex; gap: 35px; align-items: flex-start; }
        .sidebar-filtros { width: 300px; flex-shrink: 0; background: #fff; padding: 25px 20px; border-radius: 20px; border: 1px solid #f3f4f6; box-shadow: 0 4px 15px rgba(0,0,0,0.03); position: sticky; top: 100px; max-height: calc(100vh - 120px); overflow-y: auto; box-sizing: border-box; }
        
        .sidebar-filtros::-webkit-scrollbar { width: 6px; }
        .sidebar-filtros::-webkit-scrollbar-track { background: transparent; }
        .sidebar-filtros::-webkit-scrollbar-thumb { background-color: #e5e7eb; border-radius: 10px; }
        
        .main-productos { flex: 1; min-width: 0; }

        .select-orden { width: 100%; padding: 12px; border-radius: 10px; border: 1px solid #e5e7eb; background: #f9fafb; color: #374151; font-size: 0.9rem; outline: none; margin-bottom: 25px; cursor: pointer; }
        .select-orden:focus { border-color: ${azulModerno}; }

        .buscador-sidebar { width: 100%; box-sizing: border-box; padding: 14px 20px; border-radius: 12px; border: 1px solid #e5e7eb; background: #f9fafb; color: #1f2937; font-size: 0.95rem; outline: none; transition: border 0.3s; margin-bottom: 25px; }
        .buscador-sidebar:focus { border-color: ${azulModerno}; background: #fff; box-shadow: 0 0 0 3px ${azulModerno}20; }

        .migas { margin-bottom: 20px; font-size: 0.9rem; color: #6b7280; font-weight: 600; text-transform: uppercase; }
        .migas button { background: none; border: none; padding: 0; font: inherit; color: inherit; text-transform: inherit; cursor: pointer; }
        .migas button:hover { color: ${azulModerno}; }

        .grid-subcategorias-visual { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 20px; margin-bottom: 40px; }
        .card-subcat-visual { position: relative; height: 220px; border-radius: 16px; overflow: hidden; cursor: pointer; box-shadow: 0 4px 15px rgba(0,0,0,0.06); display: flex; align-items: flex-end; border: 1px solid #eaeaea; transition: transform 0.3s ease; }
        .card-subcat-visual:hover { transform: translateY(-5px); border-color: ${azulModerno}; }
        .card-subcat-visual img, .card-subcat-visual > div { position: absolute; inset: 0; width: 100%; height: 100%; transition: transform 0.5s ease; }
        .card-subcat-visual:hover img { transform: scale(1.08); }
        .titulo-subcat-visual { position: relative; z-index: 2; width: 100%; background: rgba(255,255,255,0.96); padding: 14px 12px; text-align: center; border-top: 1px solid #eaeaea; }

        .cabecera-grupo { display: flex; align-items: baseline; gap: 10px; margin: 8px 0 16px; padding-bottom: 8px; border-bottom: 2px solid ${azulModerno}22; }
        .cabecera-grupo h3 { margin: 0; font-size: 1.05rem; font-weight: 900; color: #1f2937; text-transform: uppercase; }
        .cabecera-grupo span { font-size: 0.8rem; color: #6b7280; font-weight: 600; }
        .grupo-productos { margin-bottom: 36px; }

        .grid-productos { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 25px; }
        .card-producto { background-color: #fff; border-radius: 16px; overflow: hidden; border: 1px solid #f3f4f6; display: flex; flex-direction: column; justify-content: space-between; transition: all 0.3s ease; box-shadow: 0 4px 10px rgba(0,0,0,0.02); }
        .card-producto:hover { box-shadow: 0 10px 25px rgba(0,0,0,0.08); transform: translateY(-4px); }
        .img-contenedor-mobile { width: 100%; height: 200px; overflow: hidden; cursor: pointer; background: #f9fafb; display: flex; align-items: center; justify-content: center; }
        .img-catalogo { width: 100%; height: 100%; object-fit: contain; padding: 10px; }

        .fila-agregar { display: flex; gap: 8px; }
        .btn-variedad { width: 100%; height: 38px; border-radius: 10px; border: none; background-color: ${azulModerno}; color: #fff; font-weight: 800; cursor: pointer; font-size: 0.8rem; letter-spacing: 0.03em; }
        .btn-variedad:hover { filter: brightness(1.08); }

        .selector-cantidad { display: flex; align-items: center; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden; background: #fff; height: 42px; flex-shrink: 0; }
        .selector-cantidad button { background: #f9fafb; border: none; width: 36px; height: 100%; display: flex; align-items: center; justify-content: center; cursor: pointer; font-weight: bold; color: #4b5563; transition: background 0.2s; font-size: 1.1rem; }
        .selector-cantidad button:hover { background: #e5e7eb; color: ${azulModerno}; }
        .selector-cantidad span { width: 32px; text-align: center; font-size: 0.95rem; font-weight: 800; color: #1f2937; }

        .contenedor-paginador { display: flex; justify-content: center; align-items: center; gap: 8px; margin-top: 50px; flex-wrap: wrap; }
        .btn-paginador { padding: 10px 16px; border-radius: 12px; border: 1px solid #e5e7eb; background: #fff; color: #374151; font-weight: 700; font-size: 0.9rem; cursor: pointer; transition: all 0.2s ease; }
        .btn-paginador:hover:not(:disabled) { border-color: ${azulModerno}; color: ${azulModerno}; background: #f9fafb; }
        .btn-paginador.activo { background-color: ${azulModerno}; color: #fff; border-color: ${azulModerno}; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
        .btn-paginador:disabled { opacity: 0.4; cursor: not-allowed; }

        .aviso-carrito { position: fixed; left: 50%; bottom: 100px; transform: translateX(-50%); background: #111827; color: #fff; padding: 12px 20px; border-radius: 999px; font-size: 0.88rem; font-weight: 600; display: flex; align-items: center; gap: 10px; z-index: 6000; box-shadow: 0 10px 30px rgba(0,0,0,0.25); max-width: 90vw; }

        .variantes-desktop { display: block; }
        .variantes-mobile { display: none; }

        @media (max-width: 860px) {
          .layout-catalogo { flex-direction: column; }
          .sidebar-filtros { width: 100%; position: relative; top: 0; margin-bottom: 20px; max-height: none; }
          .grid-subcategorias-visual { grid-template-columns: repeat(2, 1fr); }
          .grid-productos { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
          .fila-agregar { flex-direction: column; }
          .fila-agregar .selector-cantidad { align-self: center; }

          .variantes-desktop { display: none; }
          .variantes-mobile { display: flex; flex-direction: column; gap: 12px; }
          .card-variedad-mobile .img-miniatura-cuadro { cursor: pointer; }
          .card-producto h4 { height: auto !important; min-height: 40px; font-size: 0.85rem; }
          .precio-card { font-size: 1.02rem !important; }
          .card-marca { height: 130px !important; }
          .btn-variedad { letter-spacing: 0; }
        }

        @media (max-width: 480px) {
          .card-producto .img-contenedor-mobile { height: 140px; }
          .card-producto > div { padding: 12px !important; }
          .grid-marcas { grid-template-columns: 1fr; margin-bottom: 25px; }
          .aviso-carrito { font-size: 0.78rem; padding: 10px 16px; }
        }
      `}</style>

      <AnimatedContent
        distance={120}
        duration={0.9}
        ease="power3.out"
        blur={12}
        stagger={0.1}
        threshold={0.2}
        once
      >
      <div className="grid-marcas">
        {categoriasDestacadas.map((marca, idx) => {
          const esActiva = String(categoriaActiva).toLowerCase() === marca.id.toLowerCase();
          const count = marca.id === 'todos' ? productosFiltrados.length : conteosGlobales[marca.id.toLowerCase()]?.total || 0;
            
          return (
            <div key={marca.id} className={`card-marca ${esActiva ? 'activa' : ''}`} style={marca.imagen ? { backgroundImage: `url('${marca.imagen}')`, backgroundSize: 'cover', backgroundPosition: 'center' } : { background: `linear-gradient(135deg, ${COLORES_PASTEL[idx % COLORES_PASTEL.length]}, ${COLORES_PASTEL[(idx + 1) % COLORES_PASTEL.length]})` }} onClick={() => manejarSeleccionCategoria(marca.id)}>
              <span style={{ fontSize: '0.7rem', color: '#fbbf24', fontWeight: '800', textTransform: 'uppercase' }}>{marca.descripcion}</span>
              <h3 style={{ margin: '4px 0 2px 0', fontSize: '1.05rem', fontWeight: '900', color: '#fff', lineHeight: 1.2 }}>{marca.nombre}</h3>
              <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.8)', fontWeight: '600' }}>{count} PRODUCTOS</span>
            </div>
          );
        })}
      </div>
      </AnimatedContent>

      <div className="layout-catalogo">
        <aside className="sidebar-filtros">
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <input
              type="text"
              className="buscador-sidebar"
              placeholder={`🔍 BUSCAR PRODUCTO EN ... ${categoriaActiva === 'todos' ? 'todo' : etiquetaCategoriaActiva}...`}
              value={busquedaTermino}
              onChange={(e) => { navegarCatalogo(); window.scrollTo({ top: 200, behavior: 'smooth' }); setBusquedaTermino(e.target.value); setPaginaActual(1); }}
              aria-label="Buscar productos"
            />
            {(busquedaTermino || categoriaActiva !== 'todos' || subcategoriaActiva !== 'todos' || subsubcategoriaActiva !== 'todos') && (
              <button
                type="button"
                onClick={limpiarFiltros}
                title="Quitar búsqueda y filtros"
                aria-label="Limpiar búsqueda y filtros"
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  minWidth: '42px', height: '42px', borderRadius: '12px', cursor: 'pointer',
                  border: '1px solid #e5e7eb', background: '#ffffff', color: '#6b7280',
                  fontSize: '1.05rem', flexShrink: 0, transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f1f5f9'; e.currentTarget.style.color = '#111827'; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; e.currentTarget.style.color = '#6b7280'; }}
              >
                ✕
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '15px', color: '#000000' }}>
            <FaFilter size={16} color={azulModerno} />
            <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '1000' }}>Filtros</h4>
          </div>

          <select className="select-orden" value={ordenFiltro} onChange={(e) => setOrdenFiltro(e.target.value as Orden)}>
            <option value="carpeta">Por categoría</option>
            <option value="novedades">Novedades</option>
            <option value="mas_vendidos">Más Vendidos</option>
            <option value="menor_precio">Menor Precio</option>
            <option value="mayor_precio">Mayor Precio</option>
          </select>

          <div style={{ marginTop: '10px' }}>
            <div style={{ ...baseFila(categoriaActiva === 'todos'), border: categoriaActiva === 'todos' ? `1px solid ${azulModerno}40` : '1px solid transparent' }} onClick={() => manejarSeleccionCategoria('todos')}>
              <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: categoriaActiva === 'todos' ? azulModerno : '#cbd5e1', flexShrink: 0, marginLeft: '24px' }} />
              <span>Todo el catálogo</span>
              <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: '#9ca3af', fontWeight: 700 }}>{productosFiltrados.length}</span>
            </div>

            <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#9ca3af', textTransform: 'uppercase', padding: '24px 10px 10px', letterSpacing: '0.5px' }}>Categorías</div>
            {categoriasVisibles.map(cat => renderCarpetaSidebar(cat))}
          </div>
        </aside>

        <main className="main-productos" ref={mainRef}>
          {productoSeleccionado ? (
            <DetalleProducto
              producto={productoSeleccionado}
              azulModerno={azulModerno}
              cantidades={cantidadesVariedades}
              cambiarCantidad={cambiarCantidadVariedad}
              agregarDesdeDetalle={agregarDesdeDetalle}
              volverAlCatalogo={volverAlCatalogo}
              imagenDetalle={imagenDetalle}
              setImagenDetalle={setImagenDetalle}
              relacionados={relacionadosSeleccionado}
              abrirModalProducto={abrirModalProducto}
              agregar={agregar}
            />
          ) : (
            <>
          <nav className="migas">
            <button onClick={() => manejarSeleccionCategoria('todos')}>Inicio</button> » <button onClick={() => manejarSeleccionCategoria('todos')}>Productos</button>
            {categoriaActiva !== 'todos' && <> » <button onClick={() => manejarSeleccionCategoria(categoriaActiva)}>{etiquetaCategoriaActiva}</button></>}
            {subcategoriaActiva !== 'todos' && subcategoriaActiva !== SIN_SUB && <> » <button onClick={() => manejarSeleccionSubcategoria(categoriaActiva, subcategoriaActiva)}>{capitalizar(subcategoriaActiva)}</button></>}
            {subsubcategoriaActiva !== 'todos' && <> » <span>{capitalizar(subsubcategoriaActiva)}</span></>}
          </nav>

          {categoriaActiva !== 'todos' && subcategoriaActiva === 'todos' && subcategoriasVisualesConConteo.length > 0 && (
            <div className="grid-subcategorias-visual">
              {subcategoriasVisualesConConteo.map((sub, idx) => (
                <div key={`visual-${sub.key}`} className="card-subcat-visual" onClick={() => manejarSeleccionSubcategoria(categoriaActiva, sub.key)}>
                  {sub.imagen ? <img src={sub.imagen} alt={sub.label} loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: `linear-gradient(135deg, ${COLORES_PASTEL[idx % COLORES_PASTEL.length]}, ${COLORES_PASTEL[(idx + 1) % COLORES_PASTEL.length]})` }} />}
                  <div className="titulo-subcat-visual">
                    <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: '800', color: '#1f2937', textTransform: 'uppercase' }}>{sub.label}</h4>
                    <span style={{ fontSize: '0.75rem', color: azulModerno, fontWeight: '700' }}>{sub.count} PRODUCTOS</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {subsubVisualesConConteo.length > 0 && (
            <div className="grid-subcategorias-visual">
              <div
                key="visual-subsub-todos"
                className="card-subcat-visual"
                style={{ borderColor: subsubcategoriaActiva === 'todos' ? azulModerno : undefined, borderWidth: subsubcategoriaActiva === 'todos' ? 2 : undefined, boxShadow: subsubcategoriaActiva === 'todos' ? `0 0 0 3px ${azulModerno}30` : undefined }}
                onClick={() => manejarSeleccionSubcategoria(categoriaActiva, subcategoriaActiva)}
              >
                {subsubVisualesConConteo[0].imagen ? <img src={subsubVisualesConConteo[0].imagen} alt="Todos" loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: `linear-gradient(135deg, ${COLORES_PASTEL[0]}, ${COLORES_PASTEL[1]})` }} />}
                <div className="titulo-subcat-visual">
                  <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: '800', color: '#1f2937', textTransform: 'uppercase' }}>Todos</h4>
                  <span style={{ fontSize: '0.75rem', color: azulModerno, fontWeight: '700' }}>{totalSubcategoriaActiva} PRODUCTOS</span>
                </div>
              </div>
              {subsubVisualesConConteo.map((sub, idx) => {
                const activo = subsubcategoriaActiva === sub.key;
                return (
                  <div
                    key={`visual-subsub-${sub.key}`}
                    className="card-subcat-visual"
                    style={{ borderColor: activo ? azulModerno : undefined, borderWidth: activo ? 2 : undefined, boxShadow: activo ? `0 0 0 3px ${azulModerno}30` : undefined }}
                    onClick={() => manejarSeleccionSubsubcategoria(categoriaActiva, subcategoriaActiva, sub.key)}
                  >
                    {sub.imagen ? <img src={sub.imagen} alt={sub.label} loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', background: `linear-gradient(135deg, ${COLORES_PASTEL[idx % COLORES_PASTEL.length]}, ${COLORES_PASTEL[(idx + 1) % COLORES_PASTEL.length]})` }} />}
                    <div className="titulo-subcat-visual">
                      <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: '800', color: '#1f2937', textTransform: 'uppercase' }}>{sub.label}</h4>
                      <span style={{ fontSize: '0.75rem', color: azulModerno, fontWeight: '700' }}>{sub.count} PRODUCTOS</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {productosFinales.length > 0 && (
            <div style={{ marginBottom: '16px', fontSize: '0.85rem', color: '#6b7280' }}>
              Mostrando del {(paginaActual - 1) * PRODUCTOS_POR_PAGINA + 1} al {Math.min(paginaActual * PRODUCTOS_POR_PAGINA, productosFinales.length)} de {productosFinales.length} resultados (40 por página)
            </div>
          )}

          {/* La clase "grid-productos" va en el wrapper del AnimatedContent y no
              en un div por dentro: el stagger de GSAP anima a los HIJOS DIRECTOS,
              y así cada tarjeta entra por turno en lugar de animarse toda la
              grilla de golpe. */}
          {productosFinales.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#6b7280', fontSize: '1rem', border: '1px dashed #d1d5db', borderRadius: '20px' }}>No se encontraron artículos con estos filtros.</div>
          ) : grupos ? (
            grupos.map(g => (
              <AnimatedContent
                key={g.key}
                distance={110}
                duration={0.85}
                ease="power3.out"
                blur={10}
                threshold={0.12}
                once
              >
                <div className="grupo-productos">
                  <div className="cabecera-grupo"><h3>{g.titulo}</h3><span>{g.items.length} {g.items.length === 1 ? 'producto' : 'productos'}</span></div>
                  <AnimatedContent
                    className="grid-productos"
                    distance={90}
                    duration={0.7}
                    ease="power3.out"
                    blur={8}
                    stagger={0.035}
                    threshold={0.05}
                    once
                  >
                    {g.items.map((p) => <TarjetaProducto key={p.id} p={p} azulModerno={azulModerno} abrirModalProducto={abrirModalProducto} agregar={agregar} />)}
                  </AnimatedContent>
                </div>
              </AnimatedContent>
            ))
          ) : (
            <AnimatedContent
              className="grid-productos"
              distance={110}
              duration={0.85}
              ease="power3.out"
              blur={10}
              stagger={0.035}
              staggerFrom="start"
              threshold={0.1}
              once
            >
                {productosPaginadosLocal.map((p) => <TarjetaProducto key={p.id} p={p} azulModerno={azulModerno} abrirModalProducto={abrirModalProducto} agregar={agregar} />)}
            </AnimatedContent>
          )}

          {paginasTotalesCalculadas > 1 && (
            <div className="contenedor-paginador">
              <button 
                className="btn-paginador" 
                onClick={() => { setPaginaActual(Math.max(1, paginaActual - 1)); window.scrollTo({ top: 200, behavior: 'smooth' }); }}
                disabled={paginaActual === 1}
              >
                Anterior
              </button>

              {Array.from({ length: paginasTotalesCalculadas }, (_, i) => i + 1).map(num => {
                if (
                  num === 1 || 
                  num === paginasTotalesCalculadas || 
                  (num >= paginaActual - 1 && num <= paginaActual + 1)
                ) {
                  return (
                    <button
                      key={num}
                      className={`btn-paginador ${paginaActual === num ? 'activo' : ''}`}
                      onClick={() => { setPaginaActual(num); window.scrollTo({ top: 200, behavior: 'smooth' }); }}
                    >
                      {num}
                    </button>
                  );
                } else if (
                  num === paginaActual - 2 || 
                  num === paginaActual + 2
                ) {
                  return <span key={num} style={{ color: '#9ca3af', padding: '0 4px' }}>…</span>;
                }
                return null;
              })}

              <button 
                className="btn-paginador" 
                onClick={() => { setPaginaActual(Math.min(paginasTotalesCalculadas, paginaActual + 1)); window.scrollTo({ top: 200, behavior: 'smooth' }); }}
                disabled={paginaActual === paginasTotalesCalculadas}
              >
                Siguiente
              </button>
            </div>
          )}
            </>
          )}
        </main>
      </div>

      {aviso && <div className="aviso-carrito" role="status"><FaCheck size={13} color="#34d399" /> {aviso}</div>}

      {cantidadTotal > 0 && (
        <button className="btn-flotante-carrito" onClick={() => setMostrarCarrito(true)} aria-label="Abrir carrito" style={{ backgroundColor: azulModerno, position: 'fixed', bottom: '110px', right: '25px', border: 'none', borderRadius: '50%', width: '60px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', cursor: 'pointer', boxShadow: '0 4px 20px rgba(0,0,0,0.3)', zIndex: 2900 }}>
          <FaShoppingCart size={22} />
          <div style={{ position: 'absolute', top: '2px', right: '2px', backgroundColor: '#ef4444', color: '#fff', fontSize: '0.65rem', fontWeight: '900', width: '18px', height: '18px', borderRadius: '50%', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>{cantidadTotal}</div>
        </button>
      )}

    </section>
  );
}

function TarjetaProducto({ p, azulModerno, abrirModalProducto, agregar }: any) {
  const [cantidad, setCantidad] = useState(1);
  const tieneVariedades = Array.isArray(p.variedades) && p.variedades.length > 0;
  const agotado = !!p.sin_stock;

  return (
    // data-producto-id: lo usa irAProducto() para dejar la vista parada sobre
    // esta tarjeta cuando se entra al catálogo desde el buscador o la portada.
    <div className="card-producto" data-producto-id={p.id}>
      <div className="img-contenedor-mobile" onClick={() => abrirModalProducto(p)} style={{ position: 'relative', opacity: agotado ? 0.6 : 1 }}>
        {agotado && <span style={{ position: 'absolute', top: '10px', left: '10px', backgroundColor: '#374151', color: '#fff', padding: '4px 8px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: 900, zIndex: 10 }}>AGOTADO</span>}
        <img src={p.img} alt={p.nombre} className="img-catalogo" loading="lazy" />
      </div>
      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1 }}>
        <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '800', height: '42px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', color: '#1f2937', cursor: 'pointer' }} onClick={() => abrirModalProducto(p)}>
          {p.nombre}
        </h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: 'auto' }}>
          <span className="precio-card" style={{ color: azulModerno, fontWeight: '900', fontSize: '1.2rem' }}>
            ${p.precio.toLocaleString('es-AR')}
          </span>

          {agotado ? (
            <button style={{ width: '100%', height: '38px', borderRadius: '10px', border: 'none', backgroundColor: '#9ca3af', color: '#fff', fontWeight: 'bold', cursor: 'not-allowed', fontSize: '0.85rem' }} disabled>
              AGOTADO
            </button>
          ) : tieneVariedades ? (
            <>
              <span style={{ fontSize: '0.75rem', color: '#6b7280', fontWeight: 600 }}>{p.variedades.length} variedades</span>
              <button className="btn-variedad" onClick={() => abrirModalProducto(p)}>OPCIONES DISPONIBLES</button>
            </>
          ) : (
            <div className="fila-agregar">
              <div className="selector-cantidad" style={{ height: '38px' }}>
                <button onClick={() => setCantidad(c => Math.max(1, c - 1))} aria-label="Quitar uno">-</button>
                <span>{cantidad}</span>
                <button onClick={() => setCantidad(c => Math.min(99, c + 1))} aria-label="Agregar uno">+</button>
              </div>
              <button onClick={() => agregar(p, cantidad)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', height: '38px', borderRadius: '10px', border: 'none', backgroundColor: azulModerno, color: '#fff', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.85rem' }}>
                <FaShoppingCart size={14} /> AGREGAR
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface DetalleProductoProps {
  producto: Producto;
  azulModerno: string;
  cantidades: Record<string, number>;
  cambiarCantidad: (id: string, delta: number) => void;
  agregarDesdeDetalle: (p: Producto, cantidad: number, variedad?: Variedad | null) => void;
  volverAlCatalogo: () => void;
  imagenDetalle: string | null;
  setImagenDetalle: (v: string | null) => void;
  relacionados: Producto[];
  abrirModalProducto: (p: Producto) => void;
  agregar: (p: Producto, cantidad: number, variedad?: Variedad | null) => void;
}

// Vista de detalle del producto dentro de la misma ventana (reemplaza al modal)
function DetalleProducto({ producto, azulModerno, cantidades, cambiarCantidad, agregarDesdeDetalle, volverAlCatalogo, imagenDetalle, setImagenDetalle, relacionados, abrirModalProducto, agregar }: DetalleProductoProps) {
  const fotoPrincipal = imagenDetalle || producto.img;

  return (
    <div>
      <button onClick={volverAlCatalogo} style={{ border: 'none', background: 'none', color: azulModerno, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.9rem', padding: '4px 0 14px' }}>
        <FaArrowLeft size={14} /> Volver al catálogo
      </button>

      <nav className="migas">
        <button onClick={volverAlCatalogo}>Inicio</button> » <button onClick={volverAlCatalogo}>Productos</button>
        {producto.categoria && <> » <span>{capitalizar(producto.categoria.replace(/_/g, ' '))}</span></>}
        {producto.subcategoria && producto.subcategoria !== SIN_SUB && <> » <span>{capitalizar(producto.subcategoria)}</span></>}
        {producto.subsubcategoria && <> » <span>{capitalizar(producto.subsubcategoria)}</span></>}
      </nav>

      <div style={{ display: 'flex', gap: '28px', alignItems: 'flex-start', flexWrap: 'wrap', background: '#fff', border: '1px solid #f3f4f6', borderRadius: '20px', padding: '20px' }}>
        <div style={{ flex: '1 1 320px', minWidth: '280px' }}>
          <div style={{ width: '100%', aspectRatio: '1/1', borderRadius: '16px', overflow: 'hidden', border: '1px solid #e5e7eb', background: '#f9fafb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <img src={fotoPrincipal} alt={producto.nombre} style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '15px' }} />
          </div>
        </div>
        <div style={{ flex: '1 1 340px', minWidth: '280px' }}>
          <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: azulModerno, fontWeight: '800', letterSpacing: '1px' }}>
            {capitalizar((producto.categoria || '').replace(/_/g, ' '))}{producto.subcategoria && producto.subcategoria !== SIN_SUB ? ` » ${capitalizar(producto.subcategoria)}` : ''}{producto.subsubcategoria ? ` » ${capitalizar(producto.subsubcategoria)}` : ''}
          </span>
          <h2 style={{ margin: '6px 0 10px', fontSize: '1.6rem', fontWeight: '900', color: '#1f2937', lineHeight: 1.3 }}>{producto.nombre}</h2>
          <div style={{ fontSize: '1.5rem', fontWeight: '900', color: '#111827', marginBottom: '14px' }}>${Number(producto.precio).toLocaleString('es-AR')}</div>
          {producto.descripcion && <p style={{ color: '#4b5563', fontSize: '0.95rem', lineHeight: 1.6, margin: '0 0 14px' }}>{producto.descripcion}</p>}
          {producto.sin_stock && <span style={{ display: 'inline-block', padding: '6px 14px', borderRadius: '999px', backgroundColor: '#fee2e2', color: '#ef4444', fontWeight: 900, fontSize: '0.8rem' }}>AGOTADO</span>}
        </div>
      </div>

      <h4 style={{ margin: '24px 0 12px', fontSize: '1.05rem', fontWeight: '800', color: '#1f2937' }}>Opciones disponibles</h4>

      {producto.variedades && producto.variedades.length > 0 ? (
        <>
          <div className="variantes-desktop" style={{ overflowX: 'auto', background: '#fff', border: '1px solid #f3f4f6', borderRadius: '16px', padding: '6px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem', minWidth: '500px' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e5e7eb', textAlign: 'left', color: '#6b7280', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  <th style={{ padding: '10px 12px' }}>Miniatura</th>
                  <th style={{ padding: '10px 12px' }}>Variaciones</th>
                  <th style={{ padding: '10px 12px' }}>Precio</th>
                  <th style={{ padding: '10px 12px', textAlign: 'center' }}>Cantidad</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {producto.variedades.map(v => {
                  const foto = v.imagen_url || producto.img;
                  const cant = cantidades[v.id] || 1;
                  return (
                    <tr key={v.id} style={{ borderBottom: '1px solid #f3f4f6', cursor: 'pointer' }} onMouseEnter={() => setImagenDetalle(v.imagen_url || producto.img)}>
                      <td style={{ padding: '12px' }}><div style={{ width: '45px', height: '45px', borderRadius: '8px', overflow: 'hidden', background: '#f9fafb', border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><img src={foto} alt={v.nombre} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div></td>
                      <td style={{ padding: '12px', fontWeight: '700', color: '#1f2937' }}>{v.nombre}{v.codigo && <div style={{ fontSize: '0.7rem', color: '#9ca3af', fontFamily: 'monospace' }}>{v.codigo}</div>}</td>
                      <td style={{ padding: '12px', fontWeight: '800', color: '#1f2937' }}>${Number(producto.precio).toLocaleString('es-AR')}</td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <div className="selector-cantidad" style={{ height: '36px', display: 'inline-flex', margin: '0 auto', opacity: producto.sin_stock ? 0.5 : 1 }}>
                          <button onClick={() => cambiarCantidad(v.id, -1)} disabled={producto.sin_stock}>-</button>
                          <span>{cant}</span>
                          <button onClick={() => cambiarCantidad(v.id, 1)} disabled={producto.sin_stock}>+</button>
                        </div>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right' }}>
                        {producto.sin_stock ? (
                          <span style={{ color: '#ef4444', fontWeight: 800, fontSize: '0.8rem' }}>AGOTADO</span>
                        ) : (
                          <button onClick={() => agregarDesdeDetalle(producto, cant, v)} style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', backgroundColor: '#3f352f', color: '#fff', fontWeight: '800', cursor: 'pointer', fontSize: '0.78rem', whiteSpace: 'nowrap', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>AÑADIR AL CARRITO</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="variantes-mobile">
            {producto.variedades.map(v => {
              const foto = v.imagen_url || producto.img;
              const cant = cantidades[v.id] || 1;
              return (
                <div key={v.id} className="card-variedad-mobile" style={{ display: 'flex', gap: '12px', background: '#fff', border: '1px solid #f3f4f6', borderRadius: '14px', padding: '12px', alignItems: 'flex-start' }}>
                  <div
                    className="img-miniatura-cuadro"
                    style={{ width: '70px', height: '70px', flexShrink: 0, borderRadius: '10px', overflow: 'hidden', background: '#f9fafb', border: '1px solid #e5e7eb' }}
                    onClick={() => setImagenDetalle(v.imagen_url || producto.img)}
                  >
                    <img src={foto} alt={v.nombre} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span style={{ fontWeight: '700', color: '#1f2937', fontSize: '0.9rem', lineHeight: 1.25 }}>
                      {v.nombre}
                      {v.codigo && <div style={{ fontSize: '0.7rem', color: '#9ca3af', fontFamily: 'monospace' }}>{v.codigo}</div>}
                    </span>
                    <span style={{ fontWeight: '800', color: '#1f2937', fontSize: '0.95rem' }}>${Number(producto.precio).toLocaleString('es-AR')}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '2px' }}>
                      <div className="selector-cantidad" style={{ height: '36px', opacity: producto.sin_stock ? 0.5 : 1, flexShrink: 0 }}>
                        <button onClick={() => cambiarCantidad(v.id, -1)} disabled={producto.sin_stock}>-</button>
                        <span>{cant}</span>
                        <button onClick={() => cambiarCantidad(v.id, 1)} disabled={producto.sin_stock}>+</button>
                      </div>
                      {producto.sin_stock ? (
                        <span style={{ color: '#ef4444', fontWeight: 800, fontSize: '0.8rem', marginLeft: 'auto' }}>AGOTADO</span>
                      ) : (
                        <button onClick={() => agregarDesdeDetalle(producto, cant, v)} style={{ flex: 1, padding: '10px 12px', borderRadius: '10px', border: 'none', backgroundColor: '#3f352f', color: '#fff', fontWeight: '800', cursor: 'pointer', fontSize: '0.75rem', whiteSpace: 'nowrap', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                          AÑADIR AL CARRITO
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 22px', background: '#fff', border: '1px solid #f3f4f6', borderRadius: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <span style={{ fontSize: '1.4rem', fontWeight: '900', color: '#1f2937' }}>${Number(producto.precio).toLocaleString('es-AR')}</span>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <div className="selector-cantidad" style={{ opacity: producto.sin_stock ? 0.5 : 1 }}>
              <button onClick={() => cambiarCantidad('general', -1)} disabled={producto.sin_stock}>-</button>
              <span>{cantidades['general'] || 1}</span>
              <button onClick={() => cambiarCantidad('general', 1)} disabled={producto.sin_stock}>+</button>
            </div>
            {producto.sin_stock ? (
              <div style={{ padding: '0 20px', borderRadius: '12px', height: '42px', backgroundColor: '#f3f4f6', color: '#9ca3af', fontWeight: 'bold', display: 'flex', alignItems: 'center', fontSize: '0.9rem' }}>AGOTADO</div>
            ) : (
              <button onClick={() => agregarDesdeDetalle(producto, cantidades['general'] || 1, null)} style={{ padding: '0 20px', borderRadius: '12px', height: '42px', border: 'none', backgroundColor: azulModerno, color: '#fff', fontWeight: 'bold', cursor: 'pointer', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}><FaShoppingCart size={16} /> AÑADIR AL CARRITO</button>
            )}
          </div>
        </div>
      )}

      {relacionados.length > 0 && (
        <>
          <h4 style={{ margin: '30px 0 14px', fontSize: '1.05rem', fontWeight: '800', color: '#1f2937' }}>También te puede interesar</h4>
          <div className="grid-productos">
            {relacionados.map(p => <TarjetaProducto key={p.id} p={p} azulModerno={azulModerno} abrirModalProducto={abrirModalProducto} agregar={agregar} />)}
          </div>
        </>
      )}
    </div>
  );
}