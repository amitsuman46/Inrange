/** Serves the prerendered pages during `npm run dev`. A build writes them as files, see prerender.mjs. */
export const pagesPlugin = () => ({
  name: 'static-pages', apply: 'serve',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const path = (req.url ?? '').split('?')[0]
      if (!/^\/[a-z0-9-]+\/([a-z0-9-]+\/)?$/.test(path)) return next()
      try {
        const { PAGES, render } = await server.ssrLoadModule('/src/seo/render.tsx')
        const page = PAGES.find((p) => p.path === path)
        if (!page) return next()
        res.setHeader('Content-Type', 'text/html; charset=utf-8')
        res.end(await server.transformIndexHtml(path, render(page, { styles: '<script type="module" src="/src/seo/dev-styles.ts"></script>' })))
      } catch (e) { next(e) }
    })
  },
})
