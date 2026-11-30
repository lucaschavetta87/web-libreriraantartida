import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  // Fijamos la raiz del workspace en esta carpeta.
  //
  // Sin esto, Next detecta varios package-lock.json (el repositorio de git esta
  // en /home/lucas, un nivel por encima) y elige /home/lucas como raiz. Entonces
  // el dev server escanea toda la carpeta home y se cuelga sin llegar a compilar.
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;