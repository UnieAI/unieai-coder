import { defineConfig } from "vite"
import solidPlugin from "vite-plugin-solid"
import tailwindcss from "@tailwindcss/vite"
import { fileURLToPath } from "url"

export default defineConfig({
  plugins: [
    {
      name: "opencode-desktop:config",
      config() {
        return {
          resolve: {
            extensions: [".tsx", ".ts", ".jsx", ".js", ".json"],
            alias: {
              "@": fileURLToPath(new URL("./src", import.meta.url)),
            },
          },
          worker: {
            format: "es",
          },
        }
      },
    },
    tailwindcss(),
    solidPlugin(),
  ],
})
