# Pictures of planets

A picture is put together from building blocks and computed. It needs ffmpeg, nothing else.

```sh
npm run planets                                  # all pictures of the game, into public/planets
npm run planets -- lava ice                      # only these two
npm run planets -- --draft lava                  # small and rough, in seconds, into screenshots/planets
npm run planets -- --floor=clouds ocean          # a draft with another floor: belt, clouds or none
npm run planets -- --draft --seed=5 moon         # other stars, other rocks
```

| block  | where                      | what it decides                                                   |
| ------ | -------------------------- | ----------------------------------------------------------------- |
| world  | [`worlds.ts`](./worlds.ts) | the ground, air, sky, place, size and tilt of a planet            |
| rings  | `rings` of a world         | how wide, how dense and how far they lean                         |
| moon   | `moon` of a world          | a small one beside it                                             |
| floor  | [`floors.ts`](./floors.ts) | what the planet rises behind: a belt of asteroids, or clouds      |
| ground | `living`, `gas`, a formula | land and sea with weather, bands of gas, or anything of the noise |
| noise  | [`noise.ts`](./noise.ts)   | clouds, ridges, craters and broken pieces to draw a ground with   |

The clouds are those of the first picture of the game, `public/dall-e-planet.png`.

## One more planet for the game

1. Add a world to `worlds.ts`, and look at it with `--draft` and each floor.
2. Give it a `floor` if it shall have one, and draw it with `npm run planets -- <name>`.
3. Name it in `src/app/planet.pictures.ts` and `src/app/styles.css`, and give it a visitor in
   `src/app/planet.visitors.tsx`. `planet.pictures.spec.ts` says what is missing.

One more picture changes which one a planet has ([ADR 0035](../../docs/decisions/0035-a-planet-is-given-a-name-by-its-id.md)).
