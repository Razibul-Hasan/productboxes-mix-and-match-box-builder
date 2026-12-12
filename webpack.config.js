const { resolve } = require( 'path' );

// The command picks the mode, not the shell: `wp-scripts start` runs
// `webpack watch` (or `serve` with --hot) and must build for development even
// when NODE_ENV=production is left in the environment; `wp-scripts build`
// must always build for production. Set before the default config is loaded,
// because it reads NODE_ENV once at require time.
const isDevServer = process.argv.some(
	( arg ) => arg === 'watch' || arg === 'serve'
);
process.env.NODE_ENV = isDevServer ? 'development' : 'production';

const defaultConfig = require( '@wordpress/scripts/config/webpack.config' );

// On Windows the same folder can be reported as `c:\…` (VS Code terminals) or
// `C:\…` (other shells). mini-css-extract-plugin keys its cached classes by
// absolute path, so a cache written under one spelling cannot be read under
// the other. Keep one cache per spelling so they never mix.
const driveTag = /^[a-z]:/.test( __dirname ) ? '-lowerdrive' : '';

module.exports = {
	...defaultConfig,
	// Reuse compiled modules between builds. Rebuilt whenever this file, the
	// lockfile, the installed packages or the build tools change, so a stale
	// cache cannot leak into a release.
	cache: {
		type: 'filesystem',
		name: `${ defaultConfig.mode }${ driveTag }`,
		cacheDirectory: resolve( __dirname, 'node_modules/.cache/webpack' ),
		buildDependencies: {
			config: [
				__filename,
				resolve( __dirname, 'package-lock.json' ),
				resolve( __dirname, 'node_modules/.package-lock.json' ),
			],
		},
	},
	output: {
		...defaultConfig.output,
		enabledLibraryTypes: [ 'window' ],
	},
	entry: () => ( {
		...defaultConfig.entry(),
		admin: './src/admin/index.js',
		storefront: './src/storefront/index.js',
		tokens: './src/styles/tokens.js',
		components: {
			import: './src/styles/components.js',
			library: { name: 'mmbbComponents', type: 'window' },
		},
	} ),
};
