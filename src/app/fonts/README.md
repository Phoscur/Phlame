# Headline font

`archivo-black.woff2` is [Archivo Black](https://github.com/Omnibus-Type/ArchivoBlack) 1.006 under
the SIL Open Font License, see [OFL.txt](./OFL.txt). It holds the letters of English and German,
digits and punctuation: 10.5 kB instead of 91 kB. Any other letter falls back to the system's font.

To add letters, take `ArchivoBlack-Regular.ttf` from
[google/fonts](https://github.com/google/fonts/tree/main/ofl/archivoblack), widen the list and
write the file again with [fontTools](https://github.com/fonttools/fonttools):

```
pyftsubset ArchivoBlack-Regular.ttf --flavor=woff2 --output-file=archivo-black.woff2 \
  --name-IDs='*' --notdef-outline --layout-features=kern,liga,mark,ccmp,locl,tnum,case \
  --unicodes=U+0020-007E,U+00A0,U+00C4,U+00D6,U+00DC,U+00DF,U+00E4,U+00F6,U+00FC,U+2013,U+2014,U+2019,U+2026
```
