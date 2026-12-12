import fs from 'node:fs'

const dir = 'dist/assets'
const cssFile = fs.readdirSync(dir).find((name) => name.endsWith('.css'))
const css = fs.readFileSync(`${dir}/${cssFile}`, 'utf8')
const jsFile = fs.readdirSync(dir).find((name) => name.endsWith('.js') && !name.includes('esm'))
const js = fs.readFileSync(`${dir}/${jsFile}`, 'utf8')

const show = (label, text, needle) => {
  const at = text.indexOf(needle)
  console.log(`\n[${label}] ${at < 0 ? 'not found' : `at ${at}`}`)
  if (at >= 0) console.log(text.slice(at - 40, at + 120))
}

show('CSS 639 media query', css, '639')
show('JS bottom nav track', js, 'repeat(5,')
console.log('\nJS 5-col minmax present:', js.includes('repeat(5,minmax(0,1fr))') || js.includes('repeat(5, minmax(0, 1fr))'))
