import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Colores Innmetec (innmetec.com + logo)
        'in-azul': '#0274be',
        'in-azul-hover': '#025e9a',
        'in-azul-claro': '#e6f2fa',
        'in-marino': '#2c4e9e',
        'in-celeste': '#7db3e1',
        'in-oscuro': '#1d3461',
        'in-fondo': '#f2f5f7',
        'in-borde': '#cbd2de',
        // Semánticos (mismas reglas de C3)
        'in-verde': '#27ae60',
        'in-amarillo': '#f39c12',
        'in-rojo': '#e74c3c',
      },
    },
  },
  plugins: [],
}

export default config
