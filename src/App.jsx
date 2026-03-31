import { useEffect, useState } from 'react'
import './App.css'

const SYMBOL_SETS = {
  crochet: [
    { symbol: '○', name: 'Chain', abbr: 'ch' },
    { symbol: '•', name: 'Slip stitch', abbr: 'sl st' },
    { symbol: '×', name: 'Single crochet', abbr: 'sc' },
    { symbol: 'T', name: 'Double crochet', abbr: 'dc' },
    { symbol: 'V', name: 'Increase', abbr: 'inc' },
    { symbol: 'Λ', name: 'Decrease', abbr: 'dec' },
  ],
  knitting: [
    { symbol: 'K', name: 'Knit', abbr: 'k' },
    { symbol: 'P', name: 'Purl', abbr: 'p' },
    { symbol: 'O', name: 'Yarn over', abbr: 'yo' },
    { symbol: '/', name: 'Knit 2 together', abbr: 'k2tog' },
    { symbol: '⟍', name: 'Slip, slip, knit', abbr: 'ssk' },
    { symbol: 'M', name: 'Place marker', abbr: 'pm' },
  ],
}

const QUICK_TIPS = [
  'Use a clear, close-up photo with even lighting.',
  'Mobile browsers can open the camera directly from the upload field.',
  'The generated chart is a draft guide and should be reviewed before making a final pattern.',
]

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to read that image.'))
    image.src = source
  })
}

function compressRow(stitches) {
  if (!stitches.length) {
    return ''
  }

  const parts = []
  let current = stitches[0]
  let count = 1

  for (let index = 1; index < stitches.length; index += 1) {
    if (stitches[index].abbr === current.abbr) {
      count += 1
      continue
    }

    parts.push(count === 1 ? current.abbr : `${current.abbr} x${count}`)
    current = stitches[index]
    count = 1
  }

  parts.push(count === 1 ? current.abbr : `${current.abbr} x${count}`)
  return parts.join(', ')
}

function describeColor(red, green, blue) {
  const spread = Math.max(red, green, blue) - Math.min(red, green, blue)

  if (spread < 18) {
    return 'neutral yarn tone'
  }

  if (red >= green && red >= blue) {
    return 'warm-toned yarn'
  }

  if (green >= red && green >= blue) {
    return 'earthy green yarn'
  }

  return 'cool-toned yarn'
}

async function analyzeImage(file, settings, notes) {
  const source = URL.createObjectURL(file)

  try {
    const image = await loadImage(source)
    const canvas = document.createElement('canvas')
    canvas.width = settings.columns
    canvas.height = settings.rows

    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.drawImage(image, 0, 0, settings.columns, settings.rows)

    const { data } = context.getImageData(0, 0, settings.columns, settings.rows)
    const symbolSet = SYMBOL_SETS[settings.craftType]
    const chart = []
    const counts = {}

    let redTotal = 0
    let greenTotal = 0
    let blueTotal = 0
    let brightnessTotal = 0
    let contrastTotal = 0

    const loweredNotes = notes.toLowerCase()
    const airyBias = /lace|airy|open|mesh|granny/.test(loweredNotes) ? 0.08 : 0
    const denseBias = /dense|amigurumi|rib|cable|thick/.test(loweredNotes) ? -0.08 : 0

    for (let row = 0; row < settings.rows; row += 1) {
      const rowStitches = []

      for (let column = 0; column < settings.columns; column += 1) {
        const pixelIndex = (row * settings.columns + column) * 4
        const red = data[pixelIndex]
        const green = data[pixelIndex + 1]
        const blue = data[pixelIndex + 2]

        const brightness = (red + green + blue) / 3
        const contrast =
          (Math.abs(red - green) + Math.abs(green - blue) + Math.abs(blue - red)) /
          3
        const rowWave = ((row + column) % 4) / 18
        const weighted = clamp(
          brightness / 255 + contrast / 255 * 0.35 + rowWave + airyBias + denseBias,
          0,
          0.999,
        )

        const symbolIndex = Math.floor(weighted * symbolSet.length)
        const stitch = symbolSet[symbolIndex]

        rowStitches.push(stitch)
        counts[stitch.abbr] = (counts[stitch.abbr] || 0) + 1

        redTotal += red
        greenTotal += green
        blueTotal += blue
        brightnessTotal += brightness
        contrastTotal += contrast
      }

      chart.push(rowStitches)
    }

    const orderedRows = [...chart].reverse()
    const writtenPattern = orderedRows.map((rowStitches, index) => {
      const rowText = compressRow(rowStitches)
      const suffix = settings.craftType === 'knitting' ? ', turn.' : '.'
      return `Row ${index + 1}: ${rowText}${suffix}`
    })

    const totalCells = settings.rows * settings.columns
    const dominantEntry = Object.entries(counts).sort((left, right) => right[1] - left[1])[0]
    const dominant = symbolSet.find((item) => item.abbr === dominantEntry[0])

    const averageRed = Math.round(redTotal / totalCells)
    const averageGreen = Math.round(greenTotal / totalCells)
    const averageBlue = Math.round(blueTotal / totalCells)
    const averageBrightness = brightnessTotal / totalCells
    const averageContrast = contrastTotal / totalCells

    let textureNote = 'Soft stitch texture detected.'
    if (averageContrast > 42) {
      textureNote = 'Strong stitch texture detected with visible definition.'
    } else if (averageBrightness > 180) {
      textureNote = 'Light, airy texture detected with more open spacing.'
    }

    return {
      chart,
      writtenPattern,
      counts,
      totalCells,
      dominantName: dominant?.name ?? 'Mixed stitches',
      colorNote: describeColor(averageRed, averageGreen, averageBlue),
      textureNote,
    }
  } finally {
    URL.revokeObjectURL(source)
  }
}

function formatPatternExport(pattern, settings, notes) {
  const craftLabel = settings.craftType === 'crochet' ? 'Crochet' : 'Knitting'
  const legendText = SYMBOL_SETS[settings.craftType]
    .map((item) => `${item.symbol} = ${item.abbr} (${item.name})`)
    .join('\n')
  const countText = Object.entries(pattern.counts)
    .sort((left, right) => right[1] - left[1])
    .map(([abbr, count]) => `${abbr}: ${count}`)
    .join('\n')

  return [
    'StitchSketch draft template',
    '',
    `Craft: ${craftLabel}`,
    `Grid: ${settings.rows} rows x ${settings.columns} stitches`,
    `Texture note: ${pattern.textureNote}`,
    `Color note: ${pattern.colorNote}`,
    notes ? `Project notes: ${notes}` : null,
    '',
    'Legend:',
    legendText,
    '',
    'Written pattern:',
    ...pattern.writtenPattern,
    '',
    'Estimated stitch counts:',
    countText,
  ]
    .filter(Boolean)
    .join('\n')
}

function App() {
  const [settings, setSettings] = useState({
    craftType: 'crochet',
    rows: 12,
    columns: 12,
  })
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [pattern, setPattern] = useState(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!file) {
      setPreviewUrl('')
      return undefined
    }

    const nextPreviewUrl = URL.createObjectURL(file)
    setPreviewUrl(nextPreviewUrl)

    return () => URL.revokeObjectURL(nextPreviewUrl)
  }, [file])

  async function handleGenerate() {
    if (!file) {
      setError('Add a photo first to create the stitch draft.')
      return
    }

    setIsGenerating(true)
    setError('')
    setStatus('Analyzing the photo and drafting the pattern...')

    try {
      const nextPattern = await analyzeImage(file, settings, notes)
      setPattern(nextPattern)
      setStatus('Pattern draft ready to review, copy, or download.')
    } catch (nextError) {
      setPattern(null)
      setStatus('')
      setError(nextError.message || 'Something went wrong while analyzing the image.')
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleCopy() {
    if (!pattern) {
      return
    }

    try {
      await navigator.clipboard.writeText(formatPatternExport(pattern, settings, notes))
      setStatus('Template copied to your clipboard.')
    } catch {
      setStatus('Copy was blocked by the browser, but you can still download the file.')
    }
  }

  function handleDownload() {
    if (!pattern) {
      return
    }

    const textFile = new Blob([formatPatternExport(pattern, settings, notes)], {
      type: 'text/plain;charset=utf-8',
    })
    const downloadUrl = URL.createObjectURL(textFile)
    const link = document.createElement('a')

    link.href = downloadUrl
    link.download = 'stitch-template.txt'
    link.click()

    URL.revokeObjectURL(downloadUrl)
    setStatus('Template downloaded as a text file.')
  }

  const craftLabel = settings.craftType === 'crochet' ? 'Crochet' : 'Knitting'

  return (
    <div className="app-shell">
      <header className="hero-card">
        <span className="badge">React + Vercel ready</span>
        <h1>Turn a knit or crochet photo into a draft stitch template.</h1>
        <p className="hero-copy">
          Upload a swatch or take a photo on your phone, then generate a written set
          of rows plus a symbol chart for each stitch.
        </p>
        <div className="hero-actions">
          <button className="button-primary" onClick={handleGenerate} disabled={isGenerating}>
            {isGenerating ? 'Generating…' : 'Generate template'}
          </button>
          <button
            className="button-secondary"
            onClick={() => {
              setFile(null)
              setPattern(null)
              setStatus('')
              setError('')
            }}
            type="button"
          >
            Reset
          </button>
        </div>
        <ul className="tip-list hero-tips">
          {QUICK_TIPS.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </header>

      <main className="dashboard">
        <section className="panel">
          <div className="panel-heading">
            <h2>1. Upload your fabric photo</h2>
            <p>Mobile browsers can use the camera directly from the same field.</p>
          </div>

          <div className="form-grid">
            <label className="field field-full">
              <span>Photo input</span>
              <input
                className="file-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(event) => {
                  const nextFile = event.target.files?.[0] ?? null
                  setFile(nextFile)
                  setPattern(null)
                  setStatus('')
                  setError('')
                }}
              />
            </label>

            <label className="field">
              <span>Craft</span>
              <select
                value={settings.craftType}
                onChange={(event) =>
                  setSettings((current) => ({ ...current, craftType: event.target.value }))
                }
              >
                <option value="crochet">Crochet</option>
                <option value="knitting">Knitting</option>
              </select>
            </label>

            <label className="field">
              <span>Rows</span>
              <input
                type="range"
                min="6"
                max="18"
                value={settings.rows}
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    rows: Number(event.target.value),
                  }))
                }
              />
              <strong className="range-value">{settings.rows}</strong>
            </label>

            <label className="field">
              <span>Stitches per row</span>
              <input
                type="range"
                min="6"
                max="18"
                value={settings.columns}
                onChange={(event) =>
                  setSettings((current) => ({
                    ...current,
                    columns: Number(event.target.value),
                  }))
                }
              />
              <strong className="range-value">{settings.columns}</strong>
            </label>

            <label className="field field-full">
              <span>Notes for the draft</span>
              <textarea
                rows="4"
                placeholder="Optional: granny square, ribbing, lace, dense amigurumi, etc."
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </label>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <h2>2. Preview</h2>
            <p>{file ? `${file.name} loaded` : 'No image selected yet'}</p>
          </div>

          <div className="preview-frame">
            {previewUrl ? (
              <img src={previewUrl} alt="Uploaded knit or crochet item" />
            ) : (
              <div className="placeholder">
                <p>Choose an image to preview it here.</p>
                <p className="placeholder-subtle">Best results come from flat, close-up photos.</p>
              </div>
            )}
          </div>
        </section>

        <section className="panel panel-wide">
          <div className="panel-heading results-heading">
            <div>
              <h2>3. Draft pattern results</h2>
              <p>
                {pattern
                  ? `${craftLabel} chart generated for ${settings.rows} rows × ${settings.columns} stitches.`
                  : 'Generate a template to see the written pattern and stitch chart.'}
              </p>
            </div>
            <div className="export-actions">
              <button className="button-secondary" onClick={handleCopy} disabled={!pattern}>
                Copy text
              </button>
              <button className="button-secondary" onClick={handleDownload} disabled={!pattern}>
                Download .txt
              </button>
            </div>
          </div>

          {error ? <p className="message error-message">{error}</p> : null}
          {status ? <p className="message status-message">{status}</p> : null}

          {pattern ? (
            <>
              <div className="stat-grid">
                <article className="stat-card">
                  <span>Total stitches</span>
                  <strong>{pattern.totalCells}</strong>
                </article>
                <article className="stat-card">
                  <span>Dominant stitch</span>
                  <strong>{pattern.dominantName}</strong>
                </article>
                <article className="stat-card">
                  <span>Texture note</span>
                  <strong>{pattern.textureNote}</strong>
                </article>
                <article className="stat-card">
                  <span>Color note</span>
                  <strong>{pattern.colorNote}</strong>
                </article>
              </div>

              <div className="chart-layout">
                <div className="chart-wrapper">
                  <h3>Symbol chart</h3>
                  <div className="chart-table">
                    {[...pattern.chart].reverse().map((row, rowIndex) => (
                      <div
                        className="chart-row"
                        key={`row-${rowIndex}`}
                        style={{ gridTemplateColumns: `42px repeat(${row.length}, minmax(30px, 1fr))` }}
                      >
                        <span className="row-label">R{rowIndex + 1}</span>
                        {row.map((stitch, columnIndex) => (
                          <span
                            className="chart-cell"
                            key={`stitch-${rowIndex}-${columnIndex}`}
                            title={`${stitch.name} (${stitch.abbr})`}
                          >
                            {stitch.symbol}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                <aside className="legend-card">
                  <h3>Legend</h3>
                  <ul className="legend-list">
                    {SYMBOL_SETS[settings.craftType].map((item) => (
                      <li key={item.abbr} className="legend-item">
                        <span className="legend-symbol">{item.symbol}</span>
                        <span>
                          <strong>{item.abbr}</strong> — {item.name}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <h3>Estimated counts</h3>
                  <ul className="count-list">
                    {Object.entries(pattern.counts)
                      .sort((left, right) => right[1] - left[1])
                      .map(([abbr, count]) => (
                        <li key={abbr}>
                          <strong>{abbr}</strong>
                          <span>{count}</span>
                        </li>
                      ))}
                  </ul>
                </aside>
              </div>

              <div className="written-pattern">
                <h3>Written template</h3>
                <ol>
                  {pattern.writtenPattern.map((instruction) => (
                    <li key={instruction}>{instruction}</li>
                  ))}
                </ol>
              </div>

              <p className="notice">
                This MVP uses browser-based image sampling to draft a pattern, so treat the
                output as a starting point and adjust it against your real swatch.
              </p>
            </>
          ) : (
            <div className="empty-state">
              <p>Your generated stitch chart and row-by-row template will appear here.</p>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

export default App
