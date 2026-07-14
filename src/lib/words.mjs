'use strict';

/*
 * sync codes: three fun words like "mellow-crimson-cascade" - memorable
 * enough to write on a club, random enough (~26 bits over ~330 words)
 * that guessing one needs more patience than the api rate limit allows
 */

const WORDS = [
	// juggling and circus
	'cascade', 'fountain', 'shower', 'mills', 'chops', 'columns', 'box',
	'pirouette', 'backcross', 'claw', 'flash', 'feed', 'pass', 'zip',
	'zap', 'heff', 'single', 'double', 'triple', 'spin', 'toss', 'catch',
	'drop', 'gap', 'orbit', 'prechac', 'siteswap', 'juggler', 'popcorn',
	'whynot', 'bookends', 'havana', 'club', 'ball', 'ring', 'diabolo',
	'poi', 'staff', 'torch', 'unicycle', 'acrobat', 'trapeze', 'stilts',
	'circus', 'yoyo', 'tightrope',
	// animals
	'fox', 'owl', 'lynx', 'otter', 'panda', 'koala', 'gecko', 'falcon',
	'heron', 'badger', 'weasel', 'marmot', 'yak', 'ibex', 'newt', 'toad',
	'crane', 'magpie', 'raven', 'wren', 'finch', 'seal', 'orca', 'dolphin',
	'walrus', 'beaver', 'hedgehog', 'squirrel', 'chipmunk', 'moose', 'elk',
	'bison', 'camel', 'llama', 'alpaca', 'sloth', 'lemur', 'tapir', 'okapi',
	'wombat', 'quokka', 'dingo', 'kiwi', 'emu', 'pelican', 'puffin', 'gull',
	'tern', 'swan', 'goose', 'duck', 'hawk', 'eagle', 'condor', 'ferret',
	'mole', 'shrew', 'vole', 'hare', 'rabbit', 'tiger', 'lion', 'leopard',
	'cheetah', 'jaguar', 'cougar', 'bobcat', 'serval', 'caracal', 'zebra',
	'giraffe', 'rhino', 'hippo', 'gazelle', 'impala', 'oryx', 'kudu',
	// colours
	'crimson', 'scarlet', 'coral', 'amber', 'gold', 'lemon', 'lime',
	'olive', 'jade', 'emerald', 'teal', 'cyan', 'azure', 'cobalt', 'navy',
	'indigo', 'violet', 'lilac', 'mauve', 'magenta', 'pink', 'rose',
	'rust', 'copper', 'bronze', 'silver', 'pearl', 'ivory', 'cream',
	'beige', 'tan', 'maroon', 'slate', 'charcoal', 'plum', 'peach',
	'apricot', 'salmon', 'mint', 'moss', 'pine', 'forest',
	// food and spice
	'mango', 'papaya', 'guava', 'waffle', 'bagel', 'pretzel', 'taco',
	'sushi', 'ramen', 'noodle', 'pickle', 'walnut', 'almond', 'cashew',
	'pecan', 'hazel', 'cocoa', 'mocha', 'latte', 'chai', 'ginger',
	'nutmeg', 'basil', 'thyme', 'sage', 'fennel', 'caper', 'tofu',
	'honey', 'maple', 'toffee', 'fudge', 'sorbet', 'melon', 'cherry',
	// sky, sea and land
	'breeze', 'storm', 'thunder', 'drizzle', 'mist', 'fog', 'frost',
	'snow', 'hail', 'monsoon', 'aurora', 'comet', 'meteor', 'nebula',
	'nova', 'quasar', 'pulsar', 'galaxy', 'lunar', 'solar', 'tide',
	'wave', 'reef', 'lagoon', 'fjord', 'delta', 'dune', 'mesa', 'canyon',
	'ridge', 'summit', 'glacier', 'tundra', 'prairie', 'meadow', 'grove',
	'fern', 'cedar', 'willow', 'aspen', 'birch', 'rowan', 'alder',
	'juniper', 'laurel',
	// adjectives
	'happy', 'sunny', 'cozy', 'brave', 'calm', 'clever', 'dizzy', 'eager',
	'fancy', 'gentle', 'jolly', 'keen', 'lively', 'merry', 'nifty',
	'peppy', 'quick', 'rapid', 'sleek', 'smooth', 'snappy', 'spry',
	'sturdy', 'swift', 'tidy', 'witty', 'zesty', 'zippy', 'agile', 'bold',
	'bouncy', 'breezy', 'bright', 'cheeky', 'chill', 'crisp', 'daring',
	'dreamy', 'fluffy', 'funky', 'fuzzy', 'giddy', 'glossy', 'groovy',
	'jaunty', 'jazzy', 'lofty', 'lucky', 'mellow', 'perky', 'plucky',
	'proud', 'quirky', 'shiny', 'silky', 'sly', 'sparky', 'spiffy',
	'stellar', 'toasty', 'twirly', 'wacky', 'whirly', 'wiggly', 'wobbly',
	'zany',
	// objects
	'anchor', 'banjo', 'cello', 'fiddle', 'drum', 'chime', 'bell', 'kite',
	'compass', 'lantern', 'marble', 'pebble', 'prism', 'quilt', 'rocket',
	'saddle', 'teapot', 'trumpet', 'tuba', 'ukulele', 'wagon', 'whistle',
	'zeppelin', 'hammock', 'igloo', 'jigsaw', 'kayak', 'ladder', 'magnet',
	'origami', 'paddle', 'puzzle', 'robot', 'sled', 'tandem', 'velvet',
	'wizard', 'zipline',
];

function randomInt(n)
{
	const buf = new Uint32Array(1);
	globalThis.crypto.getRandomValues(buf);
	return buf[0] % n; // modulo bias is negligible for n far below 2^32
}

function generateSyncCode()
{
	const pick = () => WORDS[randomInt(WORDS.length)];
	return [pick(), pick(), pick()].join('-');
}

function normalizeSyncCode(input)
{
	return String(input || '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-+|-+$/g, '');
}

function isSyncCode(code)
{
	return /^[a-z]+-[a-z]+-[a-z]+$/.test(code) && code.length <= 60;
}

export {
	WORDS,
	generateSyncCode,
	normalizeSyncCode,
	isSyncCode,
};
