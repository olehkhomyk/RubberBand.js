import { useEffect, useState } from 'react'
import { createRubberBand } from 'rubber-band-js'
import { RubberBandWorkerClient } from 'rubber-band-js/worker'

function App() {
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    let active = true
    void (async () => {
      const engine = await createRubberBand()
      try {
        const sampleRate = 44_100
        const input = Float32Array.from(
          { length: 4_410 },
          (_, frame) => 0.2 * Math.sin(2 * Math.PI * 440 * frame / sampleRate),
        )
        const output = await engine.process({
          sampleRate,
          channels: [input],
          timeRatio: 1.25,
          pitchSemitones: -2,
          quality: 'fast',
        })
        const worker = await RubberBandWorkerClient.create()
        let workerLength = 0
        try {
          const workerOutput = await worker.process({
            sampleRate,
            channels: [input],
            timeRatio: 0.9,
            quality: 'fast',
          })
          workerLength = workerOutput.channels[0]?.length ?? 0
        } finally {
          worker.dispose()
        }
        if (active) setStatus(`ok:${output.channels[0]?.length ?? 0}:${workerLength}`)
      } catch (error) {
        if (active) setStatus(`error:${error instanceof Error ? error.message : String(error)}`)
      } finally {
        engine.dispose()
      }
    })()
    return () => { active = false }
  }, [])

  return <main><h1 data-testid="status">{status}</h1></main>
}

export default App
