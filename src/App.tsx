import './index.css'
import { GlassScene } from './scene/GlassScene'

export default function App() {
  return (
    <>
      <GlassScene />
      <div className="vignette" aria-hidden="true" />
      <h1 className="sr-only">Alec Yu</h1>
    </>
  )
}
