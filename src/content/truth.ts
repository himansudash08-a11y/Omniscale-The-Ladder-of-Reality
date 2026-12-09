export const TRUTH: Record<string, string> = {
  hub: `<h2>What is actually true?</h2>
<p>OMNISCALE mixes three kinds of content, and every scene carries a tag so you always know which you are looking at:</p>
<table>
<tr><td><span class="tag tag-real">REAL</span></td><td>Established physics with strong experimental support: orbits, relativity, light cones, the inverse-square law, thermodynamics of waste heat, measured energy use.</td></tr>
<tr><td><span class="tag tag-model">MODEL</span></td><td>A simplified or toy rendering of a real theory. Kaluza–Klein, Calabi–Yau spaces and branes are genuine mathematics used by physicists — but no experiment has confirmed extra dimensions exist, and our pictures are illustrations, not data.</td></tr>
<tr><td><span class="tag tag-speculative">SPECULATIVE</span></td><td>Popular-science framings and hypotheses: “the 7th dimension is branching timelines”, Kardashev Types IV–VII, the multiverse. These are ideas to think with, not findings.</td></tr>
</table>
<p>Each wing has its own “What is actually true?” page with specifics.</p>`,
  a: `<h2>Wing A · What is actually true?</h2>
<p>“The 11 dimensions” is a popular framing. Here is how each rung maps onto real science:</p>
<table>
<tr><th>Level</th><th>Status</th><th>What physicists actually say</th></tr>
<tr><td>1–2 · Line-world, Flatland</td><td><span class="tag tag-model">MODEL</span></td><td>Thought experiments (Abbott, 1884) for building intuition about dimension. No such worlds are known.</td></tr>
<tr><td>3 · Space</td><td><span class="tag tag-real">REAL</span></td><td>We observe three large spatial dimensions. Inverse-square gravity is tested from ~50 µm to Solar-System scales.</td></tr>
<tr><td>4 · Time</td><td><span class="tag tag-real">REAL</span></td><td>Special and general relativity unify space and time into 4D spacetime; tested to extreme precision (GPS, gravitational waves). The “block universe” is an interpretation, not a result.</td></tr>
<tr><td>5 · Kaluza–Klein</td><td><span class="tag tag-model">MODEL</span></td><td>A genuine 1920s theory linking gravity and electromagnetism. The simplest version fails; no extra dimension has been detected at the LHC or in short-range gravity tests.</td></tr>
<tr><td>6 · Calabi–Yau</td><td><span class="tag tag-model">MODEL</span></td><td>Superstring theory needs 10 dimensions; Calabi–Yau spaces are the standard way to hide six. Mathematically real, physically untested.</td></tr>
<tr><td>7–10 · Branches, landscape, phase space, space of laws</td><td><span class="tag tag-speculative">SPECULATIVE</span> / <span class="tag tag-model">MODEL</span></td><td>These are <b>not</b> extra spatial dimensions in string or M-theory. “7th = branching timelines … 10th = all possibilities” comes from popular media. Phase space is real mechanics but an abstract space of states, not a direction you could travel.</td></tr>
<tr><td>11 · M-theory</td><td><span class="tag tag-model">MODEL</span> / <span class="tag tag-speculative">SPECULATIVE</span></td><td>M-theory lives in 11 dimensions (10 space + time). It is incomplete and has no experimental confirmation. Brane-collision cosmology is a speculative alternative to inflation.</td></tr>
<tr><td>4D viewer</td><td><span class="tag tag-real">REAL</span></td><td>Exact geometry of 4D Euclidean space. In string theory the extra dimensions are tiny and curled up, not a large 4th direction you could rotate in.</td></tr>
</table>
<p class="dim">Key point: in physics, the 11 dimensions of M-theory are 10 spatial + 1 time, with 7 of them compactified. They are not a ladder of increasingly abstract “realities”.</p>`,
  b: `<h2>Wing B · What is actually true?</h2>
<table>
<tr><th>Claim</th><th>Status</th><th>Notes</th></tr>
<tr><td>Humanity uses ~1.9×10¹³ W, K ≈ 0.73</td><td><span class="tag tag-real">REAL</span></td><td>World primary energy ≈ 600 EJ/yr (IEA/EI 2023–24). Sagan’s formula K = (log₁₀P − 6)/10.</td></tr>
<tr><td>Type I = 10¹⁶ W, II = 10²⁶ W, III = 10³⁶ W</td><td><span class="tag tag-real">REAL</span> (definition)</td><td>Sagan’s round numbers. Kardashev’s 1964 originals were 4×10¹² W, 4×10²⁶ W and 4×10³⁷ W. The Sun emits 3.83×10²⁶ W, the Milky Way ~10³⁷ W.</td></tr>
<tr><td>Dyson swarms, orbital rings, space elevators, star lifting, Shkadov thrusters</td><td><span class="tag tag-speculative">SPECULATIVE</span></td><td>Physically allowed concepts with real engineering papers behind them. None has been built; many face severe material and mass challenges.</td></tr>
<tr><td>Waste-heat signatures</td><td><span class="tag tag-real">REAL</span> reasoning</td><td>Thermodynamics requires used energy to be radiated, typically in the mid-IR. Surveys (Ĝ, Hephaistos) have found no confirmed examples.</td></tr>
<tr><td>Types IV–VII</td><td><span class="tag tag-speculative">SPECULATIVE</span></td><td>Not part of the original scale. Here: Sagan’s formula continued (10⁴⁶, 10⁵⁶, 10⁶⁶, 10⁷⁶ W). Type V already exceeds the mass-energy budget of the observable universe.</td></tr>
<tr><td>Civilisations at any type</td><td><span class="tag tag-speculative">SPECULATIVE</span></td><td>We know of exactly one technological civilisation: us. The Fermi paradox / Great Silence is an open question.</td></tr>
</table>
<p class="dim">The Kardashev scale measures power, not wisdom, happiness or longevity. Energy growth also brings waste heat: at Type I, Earth’s own waste heat becomes a climate problem.</p>`,
  s: `<h2>Observatory · What is actually true?</h2>
<h3><span class="tag tag-real">REAL</span> The present Solar System</h3>
<p>Planet and dwarf-planet positions use JPL’s published Keplerian elements, accurate to minutes of arc for 1800–2050 and degrading slowly outside that. Sizes, masses, densities, rotation periods, axial tilts and pole directions are measured values. Comet orbits are real osculating elements.</p>
<h3><span class="tag tag-model">MODEL</span> Approximations you are seeing</h3>
<p>Moons other than ours move on circular mean orbits. Spacecraft paths are interpolated between real flyby dates, not navigation data. Explorer scale distorts distances (√r) and enlarges bodies so they can be seen at all. Beyond ±5,000 years the planets’ orbital phases are illustrative: orbits are chaotic over tens of millions of years (Laskar), so nobody can say where Earth will be in its orbit 100 million years from now.</p>
<h3><span class="tag tag-model">MODEL</span> Deep time</h3>
<p>The Sun’s future follows stellar-evolution models (Sackmann 1993, Schröder &amp; Smith 2008): a slow brightening of ~1% per 100 million years, a red giant ~5 billion years from now, a planetary nebula and a white dwarf. These are robust in outline; the exact timings carry ranges of hundreds of millions of years. Whether Earth is engulfed at the red-giant tip is genuinely unresolved, so both outcomes are offered. The Milky Way–Andromeda merger was long called certain; Gaia/HST analyses (2025) put it at roughly 50% within 10 billion years.</p>
<h3><span class="tag tag-speculative">SPECULATIVE</span> The far tail and the futures</h3>
<p>Proton decay has never been observed (lifetime &gt; 10³⁴ years if it happens at all). Black-hole evaporation by Hawking radiation is accepted theory but untested. The cosmic fate depends on dark energy: a cosmological constant gives heat death; a Big Rip or Big Crunch needs dark energy to change. The civilisation branches (A–F) are scenarios, not forecasts.</p>`,
  tour: '',
};
