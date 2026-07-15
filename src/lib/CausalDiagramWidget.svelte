<svelte:options namespace=svg />

<script>
	// relative, not $lib: this widget is also bundled standalone by rollup.api.js
	import { feedStructure } from './feeds.mjs';

	export let jif;
	export let startConfigurations;
	export let layered = false; // simultaneous throws: one line per layer instead of one per juggler
	export let steps = jif.repetition.period;

	// stroke per juggler, left hands get a tinted fill of the same colour
	const jugglerColors = [
		'#343a40', // dark slate
		'#c0392b', // red
		'#1971c2', // blue
		'#2f9e44', // green
		'#e8590c', // orange
		'#9c36b5', // purple
		'#f08c00', // amber
		'#0ca678', // teal
		'#495057', // gray
	];
	const layerChars = 'abcdefghi';

	let jugglers = {};
	const xoff = 55;
	const yoff = 70;
	const dy = 100;
	let dx;
	const r = 13
	let nJugglers;
	let nLines;
	let lineLabels = [];
	let width, height;
	let nodes = {};
	const arrowLength = 20;

	function arrow(time, step, fromLine, toLine) {
		const time2 = time + step;

		// do we need a curved line?
		if (fromLine != toLine || Math.abs(step) >= jif.timeStretchFactor * 0.7 && Math.abs(step) <= jif.timeStretchFactor) // TODO: add collision detection
			return "M" + xy(time, r, x(time2), y(toLine), fromLine) + " L" + xy(time2, r + arrowLength, x(time), y(fromLine), toLine);
		let dirX = x(time2) > x(time) ? 1 : -1;
		const dirY = fromLine ? 1 : -1;

		let offsetX = dirX * dy / 2;
		const offsetY = dirY * dy / 2;

		if (step == 0) {
			offsetX /= 2;
			dirX /= 2;
		} else if (Math.abs(step) < jif.timeStretchFactor) {
			offsetX = 0;
			dirX = 0;
		}

		const controlPoint1 = (x(time) + offsetX) + "," + (y(fromLine) + offsetY);
		const controlPoint2 = (x(time2) - offsetX) + "," + (y(fromLine) + offsetY);
		return "M" + xy(time, r, x(time) + dirX, y(fromLine) + dirY, fromLine)
				 + "C" + controlPoint1
				 + " " + controlPoint2
				 + " " + xy(time2, r + arrowLength, x(time2) - dirX, y(fromLine) + dirY, toLine);
	};

	// in a feed the feeder's layer sits between the feedee layers;
	// returns layer order top to bottom (a plain function: loop variables
	// inside reactive blocks confuse svelte's invalidation)
	function layerLineOrder(jif, throws, nLines) {
		const identity = [...Array(nLines).keys()];
		const feed = feedStructure(jif);
		if (!feed)
			return identity;
		const jugglerOfLayer = new Array(nLines).fill(undefined);
		for (const t of throws) {
			const k = t.layer || 0;
			const j = jif.limbs[t.from].juggler;
			if (jugglerOfLayer[k] === undefined)
				jugglerOfLayer[k] = j;
			else if (jugglerOfLayer[k] != j)
				return identity; // layers shared between jugglers
		}
		const feederLayers = identity.filter(k => jugglerOfLayer[k] == feed.feeder);
		const feedeeLayers = identity.filter(k => jugglerOfLayer[k] != feed.feeder);
		if (!feederLayers.length || feedeeLayers.length < 2)
			return identity;
		const half = Math.ceil(feedeeLayers.length / 2);
		return [...feedeeLayers.slice(0, half), ...feederLayers, ...feedeeLayers.slice(half)];
	}

	function x(time) { return xoff + time * dx;}
	function y(line) { return yoff + line * dy;}
	function xy(time, shorten, towardsX, towardsY, line) {
		let X = x(time);
		let Y = y(line);
		if (shorten) {
			const dx = towardsX - X;
			const dy = towardsY - Y;
			const len = Math.sqrt(dx * dx + dy * dy);
			X += shorten * dx / len;
			Y += shorten * dy / len;
		}
		return X + ',' + Y;
	}

$: {
		nJugglers = jif.jugglers.length;
		dx = layered ? 35 : 70 / jif.timeStretchFactor;

		const throws = jif.throws ? jif.throws : [];

		let lineOfLayer = [];
		if (layered) {
			// one line per layer, node colour shows the juggler, fill shade the hand
			nLines = 1 + Math.max(0, ...throws.map(t => t.layer || 0));
			const layerOrder = layerLineOrder(jif, throws, nLines);
			layerOrder.forEach((k, line) => lineOfLayer[k] = line);
			lineLabels = layerOrder.map(k => ({ name: layerChars[k] }));
		} else {
			nLines = nJugglers;
			lineLabels = [];
		}

		// causal arrows point at the throw forced by the catch: one hand cycle before landing
		const limbGap = jif.limbs.map((limb, limbId) => {
			const nThrows = throws.filter(t => t.from == limbId).length;
			return nThrows ? jif.repetition.period / nThrows : 2 * jif.timeStretchFactor;
		});

		width = steps * dx + 50;
		height = (nLines - (nLines > 1 ? 1 : 1.4)) * dy + 2 * yoff;

		nodes = [];
		for (let i = 0; i < steps; i++) {
			const th = throws[i % throws.length];
			const time = th.time + Math.floor(i / throws.length) * jif.repetition.period;
			const fromLimb = jif.limbs[th.from];
			const isLeft = fromLimb.type && fromLimb.type.match(/left/);

			const fromLine = layered ? lineOfLayer[th.layer || 0] : jif.limbs[th.from].juggler;
			const toLine = layered ? lineOfLayer[th.targetLayer !== undefined ? th.targetLayer : th.layer || 0] : jif.limbs[th.to].juggler;

			const color = jugglerColors[fromLimb.juggler % jugglerColors.length];
			nodes.push({
				r: r,
				x: x(time),
				y: y(fromLine),
				class: isLeft ? 'left' : 'right',
				style: layered ? `stroke:${color}; fill:${isLeft ? color : 'white'}; fill-opacity:${isLeft ? 0.25 : 1}` : '',
				label: th.label,
				arrow: arrow(time, th.duration - (layered ? limbGap[th.to] : 2 * jif.timeStretchFactor), fromLine, toLine), // for ladder diagram: don't subtract 2 * nJugglers
			});
		}
		nodes = nodes; // update svelte state
	}
</script>

<style>
	.arrowStroke { stroke:#0da35c }
	.arrowFill   {   fill:#0da35c }
	circle { stroke:#343a40 }
	circle.right { fill:white }
	circle.left  { fill:#b7c8d5 }
	.nodeLabel { fill: #343a40 }
</style>

<svg {width} {height}>
	<defs>
		<marker
			id=arrow
			markerWidth=10
			markerHeight=10
			refX=0
			refY=3
			orient=auto
			markerUnits=strokeWidth>
			<path
				class=arrowFill
				d='M0,0 L0,6 L9,3 z'
			/>
		</marker>
	</defs>
	<rect
		x=0
		y=0
		{width}
		{height}
		stroke=#ccc
		stroke-width=2px
		fill=none
	/>

{#if layered}
	{#each lineLabels as lineLabel, i}
		<text
			x=10
			y={yoff + 7 + i * dy}
			font-size=18
			stroke-width=0px
		>{lineLabel.name}</text>
	{/each}
	{#if startConfigurations}
		{#each startConfigurations as j, i}
			<text
				x={10 + i * 70}
				y=25
				font-size=16
				stroke-width=0px
				fill={jugglerColors[i % jugglerColors.length]}
			>{j.name} {j.startProps['left hand'] || 0}|{j.startProps['right hand'] || 0}</text>
		{/each}
	{/if}
{:else if startConfigurations}
	{#each startConfigurations as j, i}
		<text
			x=10
			y={yoff + 9 + i * dy}
			font-size=20
			stroke-width=0px
			strke=black
		>{j.name}</text>

		<text
			x=20
			y={yoff - 10 + i * dy}
			font-size=20
			stroke-width=0px
			strke=black
		>{j.startProps['left hand'] || 0}</text>

		<text
			x=20
			y={yoff + 30 + i * dy}
			font-size=20
			stroke-width=0px
			strke=black
		>{j.startProps['right hand'] || 0}</text>
	{/each}
{/if}

	{#each nodes as n}
		<circle
			cx={n.x}
			cy={n.y}
			r={n.r}
			class={n.class}
			style={n.style}
			stroke=black
			stroke-width=2
		/>
		<text
			x={n.x}
			y={n.y + 5}
			class=nodeLabel
			font-size=16
			stroke-width=0px
			text-anchor=middle
		>{n.label}</text>

		<!-- TODO allow more than one arrow per node -->
		{#if n.arrow}
			<path
				class=arrowStroke
				d={n.arrow}
				stroke-width=2px
				fill=none
				marker-end=url(#arrow)
			/>
		{/if}
	{/each}
</svg>

