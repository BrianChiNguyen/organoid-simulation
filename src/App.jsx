import { useState, useMemo, useEffect, useRef } from 'react'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Legend } from 'recharts'

// --- Custom 3D Components ---
import Organoid from './Organoid'
import Probe from './Probe'
import TrueForceArrow from './TrueForceArrow' 
import ResultantVector from './ResultantVector'
import AnchorClamps from './AnchorClamps'

// --- Math Utilities ---
import { 
  getProbeDir, 
  calculateForceAtProbe, 
  calculateEstimatedForce, 
  calculateTrueForce 
} from './physicsUtils'

// --- Helper Component: Mini Graph ---
function MiniGraph({ data, dataKey, color, title }) {
  return (
    <div style={{ background: 'rgba(20, 20, 20, 0.85)', padding: '10px', borderRadius: '8px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ color: color, fontSize: '12px', fontWeight: 'bold', marginBottom: '5px' }}>{title}</div>
      <ResponsiveContainer width="100%" height={100}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#333" />
          <YAxis stroke="#888" domain={[-1.0, 1.0]} tick={{fontSize: 9}} width={35} />
          <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export default function App() {
  // --- Global Parameters State ---
  const [scaleFactor, setScaleFactor] = useState(1)
  const [beatAmplitude, setBeatAmplitude] = useState(0.15)
  const [contractPortion, setContractPortion] = useState(0.5)
  const [beatFrequency, setBeatFrequency] = useState(1.2)
  
  // --- Orientation State ---
  const [orientX, setOrientX] = useState(0)
  const [orientY, setOrientY] = useState(1)
  const [orientZ, setOrientZ] = useState(0)

  const contractOrientation = useMemo(() => {
    const vec = new THREE.Vector3(orientX, orientY, orientZ)
    if (vec.lengthSq() === 0) return new THREE.Vector3(0, 1, 0) 
    return vec.normalize()
  }, [orientX, orientY, orientZ])

  // --- Probe Angles State ---
  const [p1Alt, setP1Alt] = useState(45)
  const [p1Az, setP1Az]  = useState(0)
  const [p2Alt, setP2Alt] = useState(45)
  const [p2Az, setP2Az]  = useState(120)
  const [p3Alt, setP3Alt] = useState(45)
  const [p3Az, setP3Az]  = useState(240)

  // --- Anchor State ---
  const [anchorsEnabled, setAnchorsEnabled] = useState(false)
  const [anchorAlt, setAnchorAlt] = useState(90)
  const [anchorAz, setAnchorAz] = useState(0)
  
  const anchorDir = useMemo(() => {
    return getProbeDir(anchorAlt, anchorAz)
  }, [anchorAlt, anchorAz])

  // --- Data Source & CSV State ---
  const [isCsvMode, setIsCsvMode] = useState(false)
  const [csvData, setCsvData] = useState([])
  const [selectedPredefCsv, setSelectedPredefCsv] = useState('')
  
  const csvStartTimeRef = useRef(Date.now())
  const CSV_SAMPLING_RATE = 100; // Hz

  // --- Live Data State ---
  const [graphData, setGraphData] = useState([])
  const [derivedOrientation, setDerivedOrientation] = useState(new THREE.Vector3(0,1,0))
  const [estimatedMagnitude, setEstimatedMagnitude] = useState(0)
  
  const prevOrientRef = useRef(new THREE.Vector3(0, 1, 0)) 
  const phaseRef = useRef(0) 

  // --- Shared CSV Parsing Logic ---
  const processCsvText = (text) => {
    const lines = text.split('\n').map(line => line.trim()).filter(line => line)
    const dataPoints = lines.map(line => {
      const cols = line.split(',')
      return parseFloat(cols[cols.length - 1])
    }).filter(val => !isNaN(val))

    if (dataPoints.length === 0) {
      alert("No valid numerical data found in CSV.")
      return
    }

    const max = Math.max(...dataPoints)
    const min = Math.min(...dataPoints)
    const range = max - min === 0 ? 1 : max - min; // Prevent division by zero
    const normalized = dataPoints.map(v => (v - min) / range)

    setCsvData(normalized)
    setIsCsvMode(true)
    csvStartTimeRef.current = Date.now() 
  }

  // --- File Upload Handlers ---
  const handleFileUpload = (event) => {
    const file = event.target.files[0]
    if (!file) return
    
    setSelectedPredefCsv('custom') // Update dropdown to show custom is active
    
    const reader = new FileReader()
    reader.onload = (e) => processCsvText(e.target.result)
    reader.readAsText(file)
  }

  // --- Predefined CSV Fetching ---
  const handlePredefSelect = async (event) => {
    const filename = event.target.value
    setSelectedPredefCsv(filename)
    
    if (!filename || filename === 'custom') return

    try {
      // Fetch directly from the public folder
      const response = await fetch(`/${filename}`)
      if (!response.ok) throw new Error("File not found")
      
      const text = await response.text()
      processCsvText(text)
    } catch (error) {
      console.error("Error loading CSV:", error)
      alert(`Could not load ${filename}. Ensure it is inside the public folder.`)
    }
  }

  // --- Data Sampling Loop ---
  useEffect(() => {
    const startTime = Date.now()
    
    const interval = setInterval(() => {
      let currentPhase = 0;
      
      if (isCsvMode && csvData.length > 0) {
        // 100 Hz Time-Based Playback
        const elapsedSeconds = (Date.now() - csvStartTimeRef.current) / 1000;
        let targetIndex = Math.floor(elapsedSeconds * CSV_SAMPLING_RATE);

        if (targetIndex >= csvData.length) {
          csvStartTimeRef.current = Date.now();
          targetIndex = 0;
        }
        currentPhase = csvData[targetIndex];
      } else {
        // Sine Wave Simulation
        const timeInSec = (Date.now() - startTime) / 1000;
        currentPhase = Math.pow(Math.sin(timeInSec * Math.PI * beatFrequency), 4);
      }
      
      phaseRef.current = currentPhase; 

      const dir1 = getProbeDir(p1Alt, p1Az)
      const dir2 = getProbeDir(p2Alt, p2Az)
      const dir3 = getProbeDir(p3Alt, p3Az)

      const f1 = calculateForceAtProbe(currentPhase, dir1, contractOrientation, contractPortion, beatAmplitude, anchorsEnabled, anchorDir)
      const f2 = calculateForceAtProbe(currentPhase, dir2, contractOrientation, contractPortion, beatAmplitude, anchorsEnabled, anchorDir)
      const f3 = calculateForceAtProbe(currentPhase, dir3, contractOrientation, contractPortion, beatAmplitude, anchorsEnabled, anchorDir)

      const { 
        resultantMagnitude, 
        derivedOrientation: newDerivedOrient, 
        estimatedTotalContraction 
      } = calculateEstimatedForce(f1, f2, f3, dir1, dir2, dir3, prevOrientRef.current)

      prevOrientRef.current.copy(newDerivedOrient)
      
      setEstimatedMagnitude(resultantMagnitude)
      setDerivedOrientation(newDerivedOrient)

      const trueMag = calculateTrueForce(currentPhase, contractOrientation, contractPortion, beatAmplitude)

      setGraphData(prev => {
        const newData = [...prev, { 
          time: ((Date.now() - startTime) / 1000).toFixed(2), 
          Probe1: f1, Probe2: f2, Probe3: f3, 
          EstimatedForce: estimatedTotalContraction,  
          TrueForce: trueMag                          
        }]
        if (newData.length > 50) newData.shift() 
        return newData
      })
    }, 50)

    return () => clearInterval(interval)
  }, [beatAmplitude, contractPortion, contractOrientation, p1Alt, p1Az, p2Alt, p2Az, p3Alt, p3Az, anchorsEnabled, anchorDir, isCsvMode, csvData, beatFrequency])

  // --- UI Layout Styles ---
  const rootStyle = { display: 'flex', flexDirection: 'column', width: '100%', height: '100vh', backgroundColor: '#111', overflow: 'hidden', fontFamily: 'system-ui, sans-serif', color: '#eee' }
  const headerStyle = { padding: '15px 20px', backgroundColor: '#1a1a1a', borderBottom: '1px solid #333', textAlign: 'center', fontSize: '24px', fontWeight: 'bold', letterSpacing: '1px', zIndex: 50 }
  const contentWrapperStyle = { display: 'flex', flexDirection: 'row', flex: 1, overflow: 'hidden' }
  const leftSidebarStyle = { width: '320px', height: '100%', backgroundColor: '#1a1a1a', borderRight: '1px solid #333', padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '15px' }
  const rightSidebarStyle = { width: '320px', height: '100%', backgroundColor: '#1a1a1a', borderLeft: '1px solid #333', padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '15px' }
  const mainViewStyle = { flex: 1, position: 'relative' }
  const labelStyle = { display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }
  const sectionStyle = { padding: '10px', background: 'rgba(0,0,0,0.3)', borderRadius: '6px' }

  return (
    <div style={rootStyle}>
      
      <div style={headerStyle}>
        Organoid Simulation (Phan-Lab @UNSW)
      </div>

      <div style={contentWrapperStyle}>
        {/* 1. LEFT SIDEBAR: Organoid State Controls */}
        <div style={leftSidebarStyle}>
          <h2 style={{ margin: '0 0 10px 0', borderBottom: '1px solid #444', paddingBottom: '10px', fontSize: '18px' }}>Organoid Setup</h2>

          <div style={sectionStyle}>
            <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>Data Source</div>
            
            <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
              <button 
                onClick={() => setIsCsvMode(false)}
                style={{ flex: 1, background: !isCsvMode ? '#4CAF50' : '#444', color: 'white', border: 'none', padding: '6px', borderRadius: '4px', cursor: 'pointer' }}>
                Simulation
              </button>
              <button 
                onClick={() => setIsCsvMode(true)}
                disabled={csvData.length === 0}
                style={{ flex: 1, background: isCsvMode ? '#2196F3' : '#444', color: 'white', border: 'none', padding: '6px', borderRadius: '4px', cursor: csvData.length === 0 ? 'not-allowed' : 'pointer', opacity: csvData.length === 0 ? 0.5 : 1 }}>
                CSV Playback
              </button>
            </div>

            <label style={{ fontSize: '11px', color: '#aaa', display: 'block', marginBottom: '4px' }}>Select Predefined Waveform:</label>
            <select 
              value={selectedPredefCsv} 
              onChange={handlePredefSelect}
              style={{ width: '100%', marginBottom: '10px', padding: '6px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px', outline: 'none' }}
            >
              <option value="">-- Select a File --</option>
              <option value="playback1.csv">playback1.csv</option>
              <option value="playback2.csv">playback2.csv</option>
              <option value="playback3.csv">playback3.csv</option>
              <option value="custom">Custom Upload...</option>
            </select>

            <label style={{ fontSize: '11px', color: '#aaa', display: 'block', marginBottom: '4px' }}>Or Import Local (.csv):</label>
            <input type="file" accept=".csv" onChange={handleFileUpload} style={{ width: '100%', fontSize: '11px' }} />
          </div>

          <div style={sectionStyle}>
            <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>Global Parameters</div>
            <div style={labelStyle}><span>Size (Scale)</span> <span>{scaleFactor.toFixed(2)}x</span></div>
            <input type="range" min="0.5" max="3" step="0.1" value={scaleFactor} onChange={(e) => setScaleFactor(parseFloat(e.target.value))} style={{ width: '100%', marginBottom: '10px' }} />

            <div style={labelStyle}><span>Beat Amplitude</span> <span>{beatAmplitude.toFixed(2)}</span></div>
            <input type="range" min="0" max="0.5" step="0.01" value={beatAmplitude} onChange={(e) => setBeatAmplitude(parseFloat(e.target.value))} style={{ width: '100%', marginBottom: '10px' }} />

            <div style={labelStyle}><span>Contracting Portion</span> <span>{contractPortion.toFixed(2)}</span></div>
            <input type="range" min="0" max="1" step="0.01" value={contractPortion} onChange={(e) => setContractPortion(parseFloat(e.target.value))} style={{ width: '100%', marginBottom: '10px' }} />

            <div style={labelStyle}><span>Beat Frequency</span> <span>{beatFrequency.toFixed(2)}</span></div>
            <input type="range" min="0.3" max="3" step="0.01" value={beatFrequency} onChange={(e) => setBeatFrequency(parseFloat(e.target.value))} style={{ width: '100%' }} disabled={isCsvMode} />
          </div>

          <div style={sectionStyle}>
            <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>Contracting Orientation (XYZ)</div>
            <div style={labelStyle}><span>X Axis</span> <span>{orientX.toFixed(1)}</span></div>
            <input type="range" min="-1" max="1" step="0.1" value={orientX} onChange={(e) => setOrientX(parseFloat(e.target.value))} style={{ width: '100%', marginBottom: '8px' }} />
            <div style={labelStyle}><span>Y Axis</span> <span>{orientY.toFixed(1)}</span></div>
            <input type="range" min="-1" max="1" step="0.1" value={orientY} onChange={(e) => setOrientY(parseFloat(e.target.value))} style={{ width: '100%', marginBottom: '8px' }} />
            <div style={labelStyle}><span>Z Axis</span> <span>{orientZ.toFixed(1)}</span></div>
            <input type="range" min="-1" max="1" step="0.1" value={orientZ} onChange={(e) => setOrientZ(parseFloat(e.target.value))} style={{ width: '100%' }} />
          </div>
        </div>

        {/* 2. MIDDLE MAIN VIEW: Canvas + Graphs */}
        <div style={mainViewStyle}>
          
          <div style={{ position: 'absolute', bottom: '20px', left: '20px', right: '20px', zIndex: 10, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
            <MiniGraph data={graphData} dataKey="Probe1" color="#00E5FF" title="Probe 1 Stress (kPa)" />
            <MiniGraph data={graphData} dataKey="Probe2" color="#FF00E5" title="Probe 2 Stress (kPa)" />
            <MiniGraph data={graphData} dataKey="Probe3" color="#E5FF00" title="Probe 3 Stress (kPa)" />
            
            <div style={{ background: 'rgba(20, 20, 20, 0.85)', padding: '10px', borderRadius: '8px', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 'bold', marginBottom: '5px', color: '#fff' }}>
                <span>Force Comparison</span>
                <span style={{ fontSize: '9px', color: '#aaa', alignSelf: 'flex-end' }}>
                  Est. Dir: [{derivedOrientation.x.toFixed(2)}, {derivedOrientation.y.toFixed(2)}, {derivedOrientation.z.toFixed(2)}]
                </span>
              </div>
              <ResponsiveContainer width="100%" height={100}>
                <LineChart data={graphData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#333" />
                  <YAxis stroke="#888" domain={[-1.5, 0.0]} tick={{fontSize: 9}} width={35} />
                  <Legend iconType="plainline" wrapperStyle={{ fontSize: '10px', bottom: -5 }} />
                  <Line type="monotone" dataKey="TrueForce" name="True Force" stroke="#FFFFFF" strokeDasharray="4 4" strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line type="monotone" dataKey="EstimatedForce" name="Estimated (Probes)" stroke="#FF6B00" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          
          <div style={{ 
            position: 'absolute', top: '15px', right: '20px', zIndex: 40, color: 'rgba(255, 255, 255, 0.4)', 
            fontSize: '12px', pointerEvents: 'none', userSelect: 'none' 
          }}>
            &copy; {new Date().getFullYear()} Dr. Chi Cong Nguyen
          </div>

          {/* 3D Scene */}
          <Canvas camera={{ position: [0, 0, 8], fov: 45 }}>
            <ambientLight intensity={1.5} />
            <directionalLight position={[10, 10, 5]} intensity={4} castShadow />
            <directionalLight position={[-10, -10, -5]} color="#ffcccc" intensity={2.5} />
            <pointLight position={[0, 0, -10]} intensity={3.0} />
            
            <AnchorClamps direction={anchorDir} enabled={anchorsEnabled} organoidRadius={2.0} />

            <Organoid 
              scaleFactor={scaleFactor}
              beatAmplitude={beatAmplitude}
              contractOrientation={contractOrientation}
              contractPortion={contractPortion}
              anchorsEnabled={anchorsEnabled}
              anchorDir={anchorDir}
              phaseRef={phaseRef} 
            />

            <Probe altitude={p1Alt} azimuth={p1Az} color="#00E5FF" radius={3.5} />
            <Probe altitude={p2Alt} azimuth={p2Az} color="#FF00E5" radius={3.5} />
            <Probe altitude={p3Alt} azimuth={p3Az} color="#E5FF00" radius={3.5} />

            <TrueForceArrow 
              orientation={contractOrientation}
              amplitude={beatAmplitude}
              portion={contractPortion}
              frequency={beatFrequency}
            />

            <ResultantVector 
              direction={derivedOrientation}
              magnitude={estimatedMagnitude} 
              frequency={beatFrequency}
            />

            <OrbitControls makeDefault />
          </Canvas>
        </div>

        {/* 3. RIGHT SIDEBAR: Sensors & Constraints */}
        <div style={rightSidebarStyle}>
          <h2 style={{ margin: '0 0 10px 0', borderBottom: '1px solid #444', paddingBottom: '10px', fontSize: '18px' }}>Sensors & Anchors</h2>

          <div style={{ ...sectionStyle, borderLeft: '4px solid #fff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <div style={{ fontWeight: 'bold' }}>Mechanical Anchors</div>
              <button 
                onClick={() => setAnchorsEnabled(!anchorsEnabled)}
                style={{
                  background: anchorsEnabled ? '#4CAF50' : '#444', color: 'white', border: 'none', 
                  padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold'
                }}>
                {anchorsEnabled ? 'ON (LOCKED)' : 'OFF (FREE)'}
              </button>
            </div>
            <div style={labelStyle}><span>Tilt (Altitude): {anchorAlt}°</span></div>
            <input type="range" min="-90" max="90" value={anchorAlt} onChange={(e) => setAnchorAlt(parseFloat(e.target.value))} style={{ width: '100%', marginBottom: '8px' }} />
            <div style={labelStyle}><span>Rotate (Azimuth): {anchorAz}°</span></div>
            <input type="range" min="0" max="360" value={anchorAz} onChange={(e) => setAnchorAz(parseFloat(e.target.value))} style={{ width: '100%' }} />
          </div>

          <div style={{ ...sectionStyle, borderLeft: '4px solid #00E5FF' }}>
            <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#00E5FF' }}>Probe 1</div>
            <div style={labelStyle}><span>Altitude: {p1Alt}°</span></div>
            <input type="range" min="-90" max="90" value={p1Alt} onChange={(e) => setP1Alt(parseFloat(e.target.value))} style={{ width: '100%' }} />
            <div style={labelStyle}><span>Azimuth: {p1Az}°</span></div>
            <input type="range" min="0" max="360" value={p1Az} onChange={(e) => setP1Az(parseFloat(e.target.value))} style={{ width: '100%' }} />
          </div>

          <div style={{ ...sectionStyle, borderLeft: '4px solid #FF00E5' }}>
            <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#FF00E5' }}>Probe 2</div>
            <div style={labelStyle}><span>Altitude: {p2Alt}°</span></div>
            <input type="range" min="-90" max="90" value={p2Alt} onChange={(e) => setP2Alt(parseFloat(e.target.value))} style={{ width: '100%' }} />
            <div style={labelStyle}><span>Azimuth: {p2Az}°</span></div>
            <input type="range" min="0" max="360" value={p2Az} onChange={(e) => setP2Az(parseFloat(e.target.value))} style={{ width: '100%' }} />
          </div>

          <div style={{ ...sectionStyle, borderLeft: '4px solid #E5FF00' }}>
            <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#E5FF00' }}>Probe 3</div>
            <div style={labelStyle}><span>Altitude: {p3Alt}°</span></div>
            <input type="range" min="-90" max="90" value={p3Alt} onChange={(e) => setP3Alt(parseFloat(e.target.value))} style={{ width: '100%' }} />
            <div style={labelStyle}><span>Azimuth: {p3Az}°</span></div>
            <input type="range" min="0" max="360" value={p3Az} onChange={(e) => setP3Az(parseFloat(e.target.value))} style={{ width: '100%' }} />
          </div>
        </div>
      </div>
      
    </div>
  )
}