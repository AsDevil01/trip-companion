# The photos of places

The app shows one photo per place, cut into layers. This folder makes the files in `public/places/` on `main`.

1. **Choose.** `find.json` holds search words per place. Put `find` in `job.txt` and push: the "Photo layers" workflow searches Wikimedia Commons for openly licensed photos and puts contact sheets on the `qa-cut` branch.
2. **Read.** Put the choices in `pick.json` (`{ place: { t: "File:…", crop?: [x0, y0, x1, y1], w?: 1800 } }`), `look` in `job.txt`, and take `conf.json` away for the moment: how near everything is, what is sky, water and building, comes back.
3. **Cut.** `conf.json` says for every place which photo, where the layers part (`cuts`, nearness 0 to 1), how it is framed (`cx`, `wide`, `top`), what is floodlit (`flood`, `lit`, `dark`), how many windows light up (`lamps`), and what the photo shows (`what`). Where the reading missed something: `edge` traces a ridge (it snaps to the photo's own edge), `key` tells leaves from bright sky, `on` says which layer an area belongs to, `level` how high a hidden shore is, `take` small dark things to bring along. Put `make` in `job.txt`: finished `.pic` files come back on `qa-cut`.
   The drawing itself drops anything fainter than about a sixth, so a breath of old sky beside an outline doesn't show. If more is left beside a building, `tools/tidy.py in.pic out.pic [x0,y0,x1,y1 of pale stone to keep]` clears it from the finished file, large and small (done for Bengaluru: `588,362,642,420`). Not for flags, nets, trees or mist: it would eat them.
4. **Pack.** `tools/pack.py <folder>` gives the files names that change with their content, puts them into `public/places/`, and writes `src/lib/world/pics.ts` and `credits.json`.
5. **Link pictures.** `tools/cards.sh` draws the 1200 by 630 pictures for `public/to/`; then `node scripts/link-previews.mjs` on `main`.

`job.txt` says `rest` when nothing should run. To redo only some places, leave only those in `conf.json` for that push, and put the full list back after.

The files in `tools/` ran on one machine and have its folders written into them; they are kept as a record of how it was done. Text in a place's own script needs its letters in `assets/fonts/local/`: `tools/mklocal.py` cuts those fonts.
