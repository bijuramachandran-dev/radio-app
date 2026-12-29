# Taranga Radio TV 1.2.0 (web app design)

Built from the website (`../index.html`) and adapted for webOS 4.x. Version 1.1.1 is in `../webos/`.

Rebuild after the website changes, from this folder:

    npm install --no-save esbuild
    node build.js
    ares-package --no-minify -o dist app

`app/` is generated: edit `build.js`, `tv.css` or `remote.js`, not the files in it.
