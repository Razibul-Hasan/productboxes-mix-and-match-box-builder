import {
	canOpenStep,
	draftRecord,
	FBT_DEFAULTS,
	fbtOf,
	giftNoteOf,
	editorReducer,
	HISTORY_LIMIT,
	initEditor,
	moveItem,
	payloadFor,
	setIn,
	stepForPath,
	stepFromQuery,
	storedDraft,
	toNumber,
	validateAll,
	validateStep,
} from '../../../src/admin/editor/state';
import {
	localInputToUtc,
	utcToLocalInput,
} from '../../../src/admin/editor/time';

const config = ( overrides = {} ) => ( {
	type: 'tiered',
	box: {
		capacity: 12,
		min_items: 4,
		allow_duplicates: true,
		max_per_product: 12,
		hide_sold_out: false,
	},
	tiers: [
		{ qty: 4, discount_type: 'percent', value: 10 },
		{ qty: 12, discount_type: 'percent', value: 25 },
	],
	sizes: [],
	bundle: { qty: 3, price: 18 },
	products: {
		source: 'manual',
		ids: [ 7 ],
		term_ids: [],
		order: 'manual',
		caps: {},
	},
	schedule: { start: null, end: null, countdown_days: 0 },
	extras: {
		gift_message: false,
		gift_wrap: { enabled: false, fee: 0 },
		free_gift: { enabled: false, product_id: 0, min_items: 12 },
	},
	design: { layout: 'both', columns: 0, headline: '' },
	placement: { page_id: 0 },
	container_product_id: 0,
	...overrides,
} );

const campaign = ( overrides = {} ) => ( {
	title: 'Holiday box',
	config: config( overrides ),
} );

describe( 'setIn and moveItem', () => {
	it( 'sets a deep value without touching the original', () => {
		const source = config();
		const next = setIn( source, 'tiers.1.value', 30 );
		expect( next.tiers[ 1 ].value ).toBe( 30 );
		expect( source.tiers[ 1 ].value ).toBe( 25 );
		expect( next.box ).toBe( source.box );
	} );

	it( 'creates missing objects along the path', () => {
		const next = setIn( config(), 'products.caps.9', 2 );
		expect( next.products.caps ).toEqual( { 9: 2 } );
	} );

	it( 'moves an entry and ignores moves that go nowhere', () => {
		expect( moveItem( [ 1, 2, 3 ], 0, 2 ) ).toEqual( [ 2, 3, 1 ] );
		expect( moveItem( [ 1, 2, 3 ], 2, 1 ) ).toEqual( [ 1, 3, 2 ] );
		const list = [ 1, 2 ];
		expect( moveItem( list, 0, 0 ) ).toBe( list );
		expect( moveItem( list, 0, 5 ) ).toBe( list );
		expect( moveItem( list, -1, 0 ) ).toBe( list );
	} );
} );

describe( 'editorReducer', () => {
	it( 'starts clean', () => {
		const state = initEditor( campaign() );
		expect( state.dirty ).toBe( false );
		expect( state.draft ).toBe( state.saved );
	} );

	it( 'marks the draft dirty on the first edit and clean again when it matches', () => {
		let state = initEditor( campaign() );
		state = editorReducer( state, {
			type: 'set',
			path: 'box.capacity',
			value: 8,
		} );
		expect( state.dirty ).toBe( true );
		expect( state.saved.config.box.capacity ).toBe( 12 );
		state = editorReducer( state, {
			type: 'set',
			path: 'box.capacity',
			value: 12,
		} );
		expect( state.dirty ).toBe( false );
	} );

	it( 'patches several fields as one undo step', () => {
		let state = initEditor( campaign() );
		state = editorReducer( state, {
			type: 'patch',
			values: { 'products.ids': [ 8 ], 'curated.required': [ 8 ] },
		} );
		expect( state.draft.config.products.ids ).toEqual( [ 8 ] );
		expect( state.draft.config.curated.required ).toEqual( [ 8 ] );
		expect( state.dirty ).toBe( true );
		state = editorReducer( state, { type: 'undo' } );
		expect( state.draft.config.products.ids ).toEqual( [ 7 ] );
		expect( state.dirty ).toBe( false );
	} );

	it( 'edits the title', () => {
		let state = initEditor( campaign() );
		state = editorReducer( state, { type: 'title', value: 'New name' } );
		expect( state.draft.title ).toBe( 'New name' );
		expect( state.dirty ).toBe( true );
	} );

	it( 'discard restores the saved copy', () => {
		let state = initEditor( campaign() );
		state = editorReducer( state, {
			type: 'set',
			path: 'type',
			value: 'bundle',
		} );
		state = editorReducer( state, { type: 'discard' } );
		expect( state.draft.config.type ).toBe( 'tiered' );
		expect( state.dirty ).toBe( false );
	} );

	it( 'takes the server copy as saved and draft when nothing changed meanwhile', () => {
		let state = initEditor( campaign() );
		state = editorReducer( state, {
			type: 'set',
			path: 'box.capacity',
			value: 99,
		} );
		const sent = state.draft;
		const server = campaign( {
			box: { ...config().box, capacity: 48 },
		} );
		state = editorReducer( state, {
			type: 'saved',
			campaign: server,
			sent,
		} );
		expect( state.saved.config.box.capacity ).toBe( 48 );
		expect( state.draft.config.box.capacity ).toBe( 48 );
		expect( state.dirty ).toBe( false );
	} );

	it( 'keeps edits made while the save was running', () => {
		let state = initEditor( campaign() );
		state = editorReducer( state, {
			type: 'set',
			path: 'box.capacity',
			value: 8,
		} );
		const sent = state.draft;
		state = editorReducer( state, {
			type: 'set',
			path: 'box.capacity',
			value: 6,
		} );
		state = editorReducer( state, {
			type: 'saved',
			campaign: campaign( { box: { ...config().box, capacity: 8 } } ),
			sent,
		} );
		expect( state.saved.config.box.capacity ).toBe( 8 );
		expect( state.draft.config.box.capacity ).toBe( 6 );
		expect( state.dirty ).toBe( true );
	} );

	it( 'ignores unknown actions and builds the save payload', () => {
		const state = initEditor( campaign() );
		expect( editorReducer( state, { type: 'nope' } ) ).toBe( state );
		expect( payloadFor( state.draft ) ).toEqual( {
			title: 'Holiday box',
			config: state.draft.config,
		} );
	} );
} );

describe( 'toNumber', () => {
	it( 'reads numbers and rejects empty or text input', () => {
		expect( toNumber( 4 ) ).toBe( 4 );
		expect( toNumber( '4.5' ) ).toBe( 4.5 );
		expect( toNumber( '' ) ).toBeNaN();
		expect( toNumber( '  ' ) ).toBeNaN();
		expect( toNumber( 'abc' ) ).toBeNaN();
		expect( toNumber( null ) ).toBeNaN();
	} );
} );

const errorsFor = ( step, overrides, title = 'Holiday box' ) =>
	validateStep( step, { title, config: config( overrides ) } );

describe( 'basics validation', () => {
	it( 'passes a named campaign', () => {
		expect( errorsFor( 'basics', {} ) ).toEqual( {} );
	} );

	it( 'needs a name', () => {
		expect( errorsFor( 'basics', {}, '   ' ) ).toHaveProperty( 'title' );
	} );

	it( 'needs the end after the start', () => {
		const schedule = {
			start: '2026-12-24T00:00:00Z',
			end: '2026-11-01T00:00:00Z',
			countdown_days: 0,
		};
		expect( errorsFor( 'basics', { schedule } ) ).toHaveProperty( [
			'schedule.end',
		] );
		expect(
			errorsFor( 'basics', {
				schedule: { ...schedule, end: schedule.start },
			} )
		).toHaveProperty( [ 'schedule.end' ] );
		expect(
			errorsFor( 'basics', {
				schedule: {
					...schedule,
					start: '2026-11-01T00:00:00Z',
					end: '2026-12-24T00:00:00Z',
				},
			} )
		).toEqual( {} );
	} );

	it( 'asks for a countdown time when an always-on campaign shows one', () => {
		const schedule = { start: null, end: null, countdown_days: 7 };
		expect( errorsFor( 'basics', { schedule } ) ).toHaveProperty( [
			'schedule.countdown_end',
		] );
		expect(
			errorsFor( 'basics', {
				schedule: {
					...schedule,
					countdown_end: '2026-12-24T00:00:00Z',
				},
			} )
		).toEqual( {} );
		expect(
			errorsFor( 'basics', {
				schedule: { ...schedule, end: '2026-12-24T00:00:00Z' },
			} )
		).toEqual( {} );
	} );

	it( 'allows only one date', () => {
		expect(
			errorsFor( 'basics', {
				schedule: {
					start: '2026-11-01T00:00:00Z',
					end: null,
					countdown_days: 0,
				},
			} )
		).toEqual( {} );
	} );
} );

describe( 'products validation', () => {
	const products = ( overrides ) => ( {
		source: 'manual',
		ids: [],
		term_ids: [],
		order: 'manual',
		caps: {},
		...overrides,
	} );

	it( 'needs a product when picking by hand', () => {
		expect(
			errorsFor( 'products', { products: products( {} ) } )
		).toHaveProperty( [ 'products.ids' ] );
		expect(
			errorsFor( 'products', { products: products( { ids: [ 3 ] } ) } )
		).toEqual( {} );
	} );

	it( 'needs a term for category and tag sources', () => {
		[ 'category', 'tag' ].forEach( ( source ) => {
			expect(
				errorsFor( 'products', { products: products( { source } ) } )
			).toHaveProperty( [ 'products.term_ids' ] );
			expect(
				errorsFor( 'products', {
					products: products( { source, term_ids: [ 2 ] } ),
				} )
			).toEqual( {} );
		} );
	} );
} );

describe( 'rules validation', () => {
	const tier = ( qty, value, kind = 'percent' ) => ( {
		qty,
		discount_type: kind,
		value,
	} );

	it( 'passes the default tiered config', () => {
		expect( errorsFor( 'rules', {} ) ).toEqual( {} );
	} );

	it( 'needs a capacity from 1 to 48', () => {
		[ 0, 49, '', 'x', 2.5 ].forEach( ( capacity ) => {
			expect(
				errorsFor( 'rules', { box: { ...config().box, capacity } } )
			).toHaveProperty( [ 'box.capacity' ] );
		} );
		expect(
			errorsFor( 'rules', {
				box: { ...config().box, capacity: 48, min_items: 4 },
				tiers: [ tier( 4, 10 ) ],
			} )
		).toEqual( {} );
	} );

	it( 'keeps the minimum between 1 and the capacity', () => {
		[ 0, 13, '' ].forEach( ( minimum ) => {
			expect(
				errorsFor( 'rules', {
					box: { ...config().box, min_items: minimum },
				} )
			).toHaveProperty( [ 'box.min_items' ] );
		} );
	} );

	it( 'keeps the per-product cap between 1 and the capacity when duplicates are allowed', () => {
		expect(
			errorsFor( 'rules', {
				box: { ...config().box, max_per_product: 13 },
			} )
		).toHaveProperty( [ 'box.max_per_product' ] );
		expect(
			errorsFor( 'rules', {
				box: {
					...config().box,
					max_per_product: 13,
					allow_duplicates: false,
				},
				products: { ...config().products, ids: [ 1, 2, 3, 4 ] },
			} )
		).toEqual( {} );
	} );

	it( 'flags a hand-picked list that can never fill the box', () => {
		const fixed = {
			type: 'fixed',
			sizes: [ tier( 4, 10 ), tier( 6, 15 ) ],
			box: { ...config().box, capacity: 6, allow_duplicates: false },
			products: { ...config().products, ids: [ 1, 2, 3, 4, 5 ] },
		};
		expect( errorsFor( 'rules', fixed ) ).toEqual( {
			'box.allow_duplicates':
				'The picked products can’t fill this box. Pick more products, or allow more of each one.',
		} );
		expect(
			errorsFor( 'rules', {
				...fixed,
				box: {
					...fixed.box,
					allow_duplicates: true,
					max_per_product: 2,
				},
			} )
		).toEqual( {} );
		expect(
			errorsFor( 'rules', {
				...fixed,
				products: {
					...fixed.products,
					source: 'category',
					ids: [],
					term_ids: [ 3 ],
				},
			} )
		).toEqual( {} );
	} );

	it( 'needs at least one tier', () => {
		expect( errorsFor( 'rules', { tiers: [] } ) ).toHaveProperty( 'tiers' );
	} );

	it( 'needs tier quantities to rise and stay within the box', () => {
		const flat = errorsFor( 'rules', {
			tiers: [ tier( 6, 10 ), tier( 6, 20 ) ],
		} );
		expect( flat ).toHaveProperty( [ 'tiers.1.qty' ] );
		const down = errorsFor( 'rules', {
			tiers: [ tier( 8, 10 ), tier( 4, 20 ) ],
		} );
		expect( down ).toHaveProperty( [ 'tiers.1.qty' ] );
		const over = errorsFor( 'rules', {
			tiers: [ tier( 4, 10 ), tier( 13, 20 ) ],
		} );
		expect( over ).toHaveProperty( [ 'tiers.1.qty' ] );
		[ 0, '', 2.5 ].forEach( ( qty ) => {
			expect(
				errorsFor( 'rules', { tiers: [ tier( qty, 10 ) ] } )
			).toHaveProperty( [ 'tiers.0.qty' ] );
		} );
	} );

	it( 'keeps percent discounts above 0 and up to 90', () => {
		[ 0, 91, '', -5 ].forEach( ( value ) => {
			expect(
				errorsFor( 'rules', { tiers: [ tier( 4, value ) ] } )
			).toHaveProperty( [ 'tiers.0.value' ] );
		} );
		expect( errorsFor( 'rules', { tiers: [ tier( 4, 90 ) ] } ) ).toEqual(
			{}
		);
	} );

	it( 'needs an amount above zero for fixed amounts and box prices', () => {
		[ 'fixed_amount', 'box_price' ].forEach( ( type ) => {
			expect(
				errorsFor( 'rules', { tiers: [ tier( 4, 0, type ) ] } )
			).toHaveProperty( [ 'tiers.0.value' ] );
			expect(
				errorsFor( 'rules', { tiers: [ tier( 4, 150, type ) ] } )
			).toEqual( {} );
		} );
	} );

	it( 'checks fixed-box sizes like tiers', () => {
		const fixed = ( sizes ) =>
			errorsFor( 'rules', { type: 'fixed', sizes } );
		expect( fixed( [] ) ).toHaveProperty( 'sizes' );
		expect(
			fixed( [ tier( 4, 12, 'box_price' ), tier( 4, 20, 'box_price' ) ] )
		).toHaveProperty( [ 'sizes.1.qty' ] );
		expect( fixed( [ tier( 4, 0, 'box_price' ) ] ) ).toHaveProperty( [
			'sizes.0.value',
		] );
		expect(
			fixed( [ tier( 4, 12, 'box_price' ), tier( 8, 20, 'box_price' ) ] )
		).toEqual( {} );
	} );

	it( 'does not check tiers on a fixed box, or sizes on a tiered one', () => {
		expect(
			errorsFor( 'rules', { type: 'fixed', tiers: [] } )
		).toHaveProperty( 'sizes' );
		expect(
			errorsFor( 'rules', {
				type: 'fixed',
				tiers: [],
				sizes: [ tier( 4, 12, 'box_price' ) ],
			} )
		).toEqual( {} );
		expect(
			errorsFor( 'rules', {
				sizes: [ tier( 0, 0, 'box_price' ) ],
			} )
		).toEqual( {} );
	} );

	it( 'checks the bundle quantity and price', () => {
		const bundle = ( overrides ) =>
			errorsFor( 'rules', {
				type: 'bundle',
				bundle: { qty: 3, price: 18, ...overrides },
			} );
		expect( bundle( {} ) ).toEqual( {} );
		expect( bundle( { price: 0 } ) ).toHaveProperty( [ 'bundle.price' ] );
		expect( bundle( { price: '' } ) ).toHaveProperty( [ 'bundle.price' ] );
		expect( bundle( { qty: 0 } ) ).toHaveProperty( [ 'bundle.qty' ] );
		expect( bundle( { qty: 13 } ) ).toHaveProperty( [ 'bundle.qty' ] );
	} );

	it( 'checks the discount of a curated set and ignores box size and tiers', () => {
		const curated = ( overrides, extra = {} ) =>
			errorsFor( 'rules', {
				type: 'curated',
				curated: {
					discount_type: 'percent',
					value: 10,
					required: [],
					...overrides,
				},
				products: { ...config().products, ids: [ 7, 8 ] },
				tiers: [],
				box: { ...config().box, capacity: '' },
				...extra,
			} );
		expect( curated( {} ) ).toEqual( {} );
		expect( curated( { value: 0 } ) ).toEqual( {
			'curated.value': 'Set a discount above zero for the full set.',
		} );
		expect( curated( { value: '' } ) ).toHaveProperty( [
			'curated.value',
		] );
		expect( curated( { value: 91 } ) ).toHaveProperty( [
			'curated.value',
		] );
		expect(
			curated( { discount_type: 'fixed_amount', value: 91 } )
		).toEqual( {} );
		expect(
			curated( { discount_type: 'box_price', value: 0 } )
		).toHaveProperty( [ 'curated.value' ] );
	} );

	it( 'needs two products for a curated set, however many of each are allowed', () => {
		const curated = ( ids ) =>
			errorsFor( 'rules', {
				type: 'curated',
				products: { ...config().products, ids },
			} );
		expect( curated( [ 7, 7 ] ) ).toHaveProperty( [
			'box.allow_duplicates',
		] );
		expect( curated( [ 7 ] ) ).toHaveProperty( [ 'box.allow_duplicates' ] );
		expect( curated( [ 7, 8 ] ) ).toEqual( {} );
		// Nothing picked is the Products step's error, not this one.
		expect( curated( [] ) ).toEqual( {} );
	} );

	it( 'keeps a curated set to hand-picked products', () => {
		const products = ( source, ids ) =>
			errorsFor( 'products', {
				type: 'curated',
				products: {
					...config().products,
					source,
					ids,
					term_ids: [ 2 ],
				},
			} );
		expect( products( 'manual', [ 7, 8 ] ) ).toEqual( {} );
		expect( products( 'category', [] ) ).toEqual( {
			'products.source':
				'A curated set uses the products you pick by hand.',
		} );
		expect( products( 'tag', [ 7 ] ) ).toHaveProperty( [
			'products.source',
		] );
		expect( products( 'manual', [] ) ).toHaveProperty( [ 'products.ids' ] );
	} );

	it( 'needs a gift wrap fee of zero or more when gift wrap is on', () => {
		const extras = ( fee, enabled = true ) => ( {
			gift_message: false,
			gift_wrap: { enabled, fee },
		} );
		expect( errorsFor( 'rules', { extras: extras( '' ) } ) ).toHaveProperty(
			[ 'extras.gift_wrap.fee' ]
		);
		expect( errorsFor( 'rules', { extras: extras( -1 ) } ) ).toHaveProperty(
			[ 'extras.gift_wrap.fee' ]
		);
		expect( errorsFor( 'rules', { extras: extras( 0 ) } ) ).toEqual( {} );
		expect( errorsFor( 'rules', { extras: extras( '', false ) } ) ).toEqual(
			{}
		);
	} );

	it( 'needs a gift product and an item count when the free gift is on', () => {
		const extras = ( gift ) => ( {
			gift_message: false,
			gift_wrap: { enabled: false, fee: 0 },
			free_gift: { enabled: true, product_id: 7, min_items: 6, ...gift },
		} );
		expect( errorsFor( 'rules', { extras: extras( {} ) } ) ).toEqual( {} );
		expect(
			errorsFor( 'rules', { extras: extras( { product_id: 0 } ) } )
		).toHaveProperty( [ 'extras.free_gift.product_id' ] );
		expect(
			errorsFor( 'rules', { extras: extras( { min_items: 13 } ) } )
		).toHaveProperty( [ 'extras.free_gift.min_items' ] );
		expect(
			errorsFor( 'rules', {
				extras: extras( { enabled: false, product_id: 0 } ),
			} )
		).toEqual( {} );
	} );
} );

describe( 'whole-draft validation', () => {
	it( 'has no errors for a complete draft and lists steps with errors', () => {
		expect( validateAll( campaign() ) ).toEqual( {} );
		const found = validateAll( {
			title: '',
			config: config( {
				tiers: [],
				products: { ...config().products, ids: [] },
			} ),
		} );
		expect( Object.keys( found ) ).toEqual( [
			'products',
			'discounts',
			'design',
		] );
	} );

	it( 'opens a step only when every step before it is valid', () => {
		const good = campaign();
		expect( canOpenStep( 2, good ) ).toBe( true );
		const noProducts = {
			title: 'x',
			config: config( { products: { ...config().products, ids: [] } } ),
		};
		expect( canOpenStep( 0, noProducts ) ).toBe( true );
		expect( canOpenStep( 1, noProducts ) ).toBe( false );
		expect( canOpenStep( 2, noProducts ) ).toBe( false );
	} );

	it( 'maps server paths to steps', () => {
		expect( stepForPath( 'title' ) ).toBe( 'design' );
		expect( stepForPath( 'schedule.end' ) ).toBe( 'discounts' );
		expect( stepForPath( 'products.ids' ) ).toBe( 'products' );
		expect( stepForPath( 'tiers.1.qty' ) ).toBe( 'discounts' );
		expect( stepForPath( 'bundle.price' ) ).toBe( 'discounts' );
		expect( stepForPath( 'curated.value' ) ).toBe( 'discounts' );
		expect( stepForPath( 'products.source' ) ).toBe( 'products' );
		expect( stepForPath( 'design.layout' ) ).toBe( 'design' );
	} );

	it( 'checks the schedule on Discounts and the name on Design', () => {
		const late = {
			title: '',
			config: config( {
				schedule: {
					start: '2026-12-02T00:00:00Z',
					end: '2026-12-01T00:00:00Z',
					countdown_days: 0,
				},
			} ),
		};
		expect( validateStep( 'discounts', late ) ).toHaveProperty( [
			'schedule.end',
		] );
		expect( validateStep( 'design', late ) ).toHaveProperty( 'title' );
		expect( validateStep( 'products', late ) ).toEqual( {} );
	} );

	it( 'reads the step from the address, including the 1.0 step names', () => {
		expect( stepFromQuery( 'products' ) ).toBe( 'products' );
		expect( stepFromQuery( 'discounts' ) ).toBe( 'discounts' );
		expect( stepFromQuery( 'design' ) ).toBe( 'design' );
		expect( stepFromQuery( 'basics' ) ).toBe( 'design' );
		expect( stepFromQuery( 'rules' ) ).toBe( 'discounts' );
		expect( stepFromQuery( 'publish' ) ).toBe( 'publish' );
		expect( stepFromQuery( 'published' ) ).toBe( 'published' );
		expect( stepFromQuery( null ) ).toBe( 'products' );
		expect( stepFromQuery( 'nonsense' ) ).toBe( 'products' );
	} );
} );

describe( 'undo and redo', () => {
	const start = () => initEditor( { ...campaign(), modified: 'x' } );
	const set = ( path, value, time ) => ( {
		type: 'set',
		path,
		value,
		time,
	} );

	it( 'undoes and redoes edits, and a new edit clears redo', () => {
		let state = start();
		state = editorReducer( state, set( 'box.capacity', 10 ) );
		state = editorReducer( state, set( 'box.min_items', 2 ) );
		expect( state.past ).toHaveLength( 2 );

		state = editorReducer( state, { type: 'undo' } );
		expect( state.draft.config.box.min_items ).toBe( 4 );
		expect( state.draft.config.box.capacity ).toBe( 10 );
		expect( state.future ).toHaveLength( 1 );

		state = editorReducer( state, { type: 'undo' } );
		expect( state.draft.config.box.capacity ).toBe( 12 );
		expect( state.dirty ).toBe( false );

		state = editorReducer( state, { type: 'redo' } );
		expect( state.draft.config.box.capacity ).toBe( 10 );
		expect( state.dirty ).toBe( true );

		state = editorReducer( state, set( 'box.capacity', 8 ) );
		expect( state.future ).toEqual( [] );
		expect( editorReducer( state, { type: 'redo' } ) ).toBe( state );
	} );

	it( 'does nothing with empty stacks or an edit that changes nothing', () => {
		const state = start();
		expect( editorReducer( state, { type: 'undo' } ) ).toBe( state );
		expect( editorReducer( state, { type: 'redo' } ) ).toBe( state );
		expect( editorReducer( state, set( 'box.capacity', 12 ) ) ).toBe(
			state
		);
	} );

	it( 'groups quick edits to one field into one step', () => {
		let state = start();
		state = editorReducer( state, {
			type: 'title',
			value: 'H',
			time: 1000,
		} );
		state = editorReducer( state, {
			type: 'title',
			value: 'Ho',
			time: 1400,
		} );
		state = editorReducer( state, {
			type: 'title',
			value: 'Hol',
			time: 1800,
		} );
		expect( state.past ).toHaveLength( 1 );
		// Another field, or a pause, starts a new step.
		state = editorReducer( state, set( 'box.capacity', 9, 1900 ) );
		state = editorReducer( state, {
			type: 'title',
			value: 'Holi',
			time: 5000,
		} );
		expect( state.past ).toHaveLength( 3 );
		state = editorReducer( state, { type: 'undo' } );
		state = editorReducer( state, { type: 'undo' } );
		state = editorReducer( state, { type: 'undo' } );
		expect( state.draft.title ).toBe( 'Holiday box' );
	} );

	it( 'keeps at most 50 snapshots', () => {
		let state = start();
		for ( let i = 1; i <= HISTORY_LIMIT + 10; i++ ) {
			state = editorReducer( state, set( 'box.capacity', i ) );
		}
		expect( state.past ).toHaveLength( HISTORY_LIMIT );
		for ( let i = 0; i < HISTORY_LIMIT + 10; i++ ) {
			state = editorReducer( state, { type: 'undo' } );
		}
		expect( state.draft.config.box.capacity ).toBe( 10 );
		expect( state.future ).toHaveLength( HISTORY_LIMIT );
	} );

	it( 'can undo a discard, and a save keeps the history', () => {
		let state = start();
		state = editorReducer( state, set( 'box.capacity', 6 ) );
		state = editorReducer( state, { type: 'discard' } );
		expect( state.dirty ).toBe( false );
		state = editorReducer( state, { type: 'undo' } );
		expect( state.draft.config.box.capacity ).toBe( 6 );

		const sent = state.draft;
		state = editorReducer( state, {
			type: 'saved',
			campaign: { title: sent.title, config: sent.config },
			sent,
		} );
		expect( state.dirty ).toBe( false );
		expect( state.past.length ).toBeGreaterThan( 0 );
	} );
} );

describe( 'draft kept in the browser', () => {
	const box = { ...campaign(), id: 5, modified: '2026-11-11T10:00:00' };

	it( 'restores a draft made on the same save', () => {
		const draft = { ...campaign(), title: 'Changed' };
		const raw = draftRecord( 3, draft, box.modified );
		expect( storedDraft( raw, box ) ).toEqual( draft );
		expect( JSON.parse( raw ).pageId ).toBe( 3 );

		let state = initEditor( box );
		state = editorReducer( state, { type: 'restore', draft } );
		expect( state.dirty ).toBe( true );
		expect( state.past ).toEqual( [] );
	} );

	it( 'ignores drafts from an older save, unchanged drafts and junk', () => {
		const draft = { ...campaign(), title: 'Changed' };
		expect(
			storedDraft( draftRecord( 0, draft, 'older' ), box )
		).toBeNull();
		expect(
			storedDraft( draftRecord( 0, campaign(), box.modified ), box )
		).toBeNull();
		expect( storedDraft( draftRecord( 0, null, box.modified ), box ) ).toBe(
			null
		);
		expect( storedDraft( 'not json', box ) ).toBeNull();
		expect( storedDraft( '{"pageId":2}', box ) ).toBeNull();
		expect( storedDraft( 'null', box ) ).toBeNull();
	} );
} );

describe( 'schedule time zones', () => {
	it( 'converts between UTC and a named zone, including daylight saving', () => {
		// New York is UTC-5 in winter and UTC-4 in summer.
		expect(
			utcToLocalInput( '2026-12-24T04:59:00Z', 'America/New_York' )
		).toBe( '2026-12-23T23:59' );
		expect(
			localInputToUtc( '2026-12-23T23:59', 'America/New_York' )
		).toBe( '2026-12-24T04:59:00Z' );
		expect(
			utcToLocalInput( '2026-07-01T04:00:00Z', 'America/New_York' )
		).toBe( '2026-07-01T00:00' );
		expect(
			localInputToUtc( '2026-07-01T00:00', 'America/New_York' )
		).toBe( '2026-07-01T04:00:00Z' );
	} );

	it( 'handles a zone ahead of UTC and a fixed offset', () => {
		expect( utcToLocalInput( '2026-11-01T00:00:00Z', 'Asia/Dhaka' ) ).toBe(
			'2026-11-01T06:00'
		);
		expect( localInputToUtc( '2026-11-01T06:00', 'Asia/Dhaka' ) ).toBe(
			'2026-11-01T00:00:00Z'
		);
		expect( utcToLocalInput( '2026-11-01T00:00:00Z', '+05:30' ) ).toBe(
			'2026-11-01T05:30'
		);
		expect( localInputToUtc( '2026-11-01T05:30', '+05:30' ) ).toBe(
			'2026-11-01T00:00:00Z'
		);
		expect( localInputToUtc( '2026-11-01T00:00', 'UTC' ) ).toBe(
			'2026-11-01T00:00:00Z'
		);
	} );

	it( 'round-trips a spring-forward time next to the change', () => {
		// 2026-03-08 02:30 does not exist in New York; the result still lands on a real instant.
		const utc = localInputToUtc( '2026-03-08T03:30', 'America/New_York' );
		expect( utc ).toBe( '2026-03-08T07:30:00Z' );
		expect( utcToLocalInput( utc, 'America/New_York' ) ).toBe(
			'2026-03-08T03:30'
		);
	} );

	it( 'returns empty values for empty or invalid input', () => {
		expect( utcToLocalInput( null, 'UTC' ) ).toBe( '' );
		expect( utcToLocalInput( 'nonsense', 'UTC' ) ).toBe( '' );
		expect( localInputToUtc( '', 'UTC' ) ).toBeNull();
		expect( localInputToUtc( 'nonsense', 'UTC' ) ).toBeNull();
	} );
} );

describe( 'giftNoteOf', () => {
	it( 'defaults both options off for a config without gift_note', () => {
		expect( giftNoteOf( {} ) ).toEqual( {
			names: false,
			hide_prices: false,
		} );
		expect( giftNoteOf( { extras: { gift_message: true } } ) ).toEqual( {
			names: false,
			hide_prices: false,
		} );
	} );

	it( 'keeps what the config has and fills the rest', () => {
		expect(
			giftNoteOf( { extras: { gift_note: { hide_prices: true } } } )
		).toEqual( { names: false, hide_prices: true } );
	} );
} );

describe( 'product page block (fbt)', () => {
	const tiers = [
		{ qty: 2, discount_type: 'percent', value: 5 },
		{ qty: 3, discount_type: 'percent', value: 10 },
		{ qty: 4, discount_type: 'percent', value: 15 },
	];
	const block = ( fbt = {}, overrides = {} ) => ( {
		type: 'fbt',
		fbt: { ...FBT_DEFAULTS, anchors: [ 7 ], ...fbt },
		tiers,
		// A block has no box size or hand-picked box products.
		box: { ...config().box, capacity: '' },
		products: { ...config().products, ids: [], term_ids: [] },
		...overrides,
	} );
	const draftOf = ( fbt, overrides ) => ( {
		title: 'Holiday box',
		config: config( block( fbt, overrides ) ),
	} );

	it( 'defaults to automatic suggestions, three of them, after Add to cart', () => {
		expect( FBT_DEFAULTS ).toEqual( {
			anchors: [],
			source: 'auto',
			ids: [],
			max: 3,
			position: 'after',
			title: '',
		} );
		expect( fbtOf( {} ) ).toEqual( FBT_DEFAULTS );
		expect( fbtOf( { fbt: { max: 4, title: 'Add these' } } ) ).toEqual( {
			...FBT_DEFAULTS,
			max: 4,
			title: 'Add these',
		} );
	} );

	it( 'passes a block with a page, and checks nothing about the box', () => {
		expect( validateAll( draftOf() ) ).toEqual( {} );
	} );

	it( 'needs a suggested product only when suggestions are picked by hand', () => {
		const products = ( fbt ) => validateStep( 'products', draftOf( fbt ) );
		expect( products( { source: 'auto' } ) ).toEqual( {} );
		expect( products( { source: 'manual', ids: [ 3 ] } ) ).toEqual( {} );
		expect( products( { source: 'manual', ids: [] } ) ).toEqual( {
			'fbt.ids':
				'Pick the products to suggest, or let the plugin choose them for you.',
		} );
	} );

	it( 'needs the most suggestions to be 2, 3 or 4', () => {
		const rules = ( max ) => validateStep( 'rules', draftOf( { max } ) );
		// Two suggestions mean three items together: the 4-item tier is too much.
		expect( rules( 2 ) ).toEqual( {
			'tiers.2.qty': 'Can’t be more than the block offers.',
		} );
		expect( rules( 4 ) ).toEqual( {} );
		expect( rules( '3' ) ).toEqual( {} );
		expect( rules( 1 ) ).toHaveProperty( [ 'fbt.max' ] );
		expect( rules( 5 ) ).toHaveProperty( [ 'fbt.max' ] );
		expect( rules( '' ) ).toHaveProperty( [ 'fbt.max' ] );
	} );

	it( 'counts the tiers against the page product plus the suggestions', () => {
		// Three suggestions mean four items together.
		const rules = ( rows, max = 3 ) =>
			validateStep( 'rules', draftOf( { max }, { tiers: rows } ) );
		const row = ( qty, value = 10 ) => ( {
			qty,
			discount_type: 'percent',
			value,
		} );
		expect( rules( [ row( 4 ) ] ) ).toEqual( {} );
		expect( rules( [ row( 5 ) ] ) ).toEqual( {
			'tiers.0.qty': 'Can’t be more than the block offers.',
		} );
		expect( rules( [ row( 5 ) ], 4 ) ).toEqual( {} );
		expect( rules( [ row( 2 ), row( 2 ) ] ) ).toHaveProperty( [
			'tiers.1.qty',
		] );
		expect( rules( [ row( 2, 0 ) ] ) ).toHaveProperty( [
			'tiers.0.value',
		] );
		expect( rules( [] ) ).toHaveProperty( [ 'tiers' ] );
	} );

	it( 'keeps the block title to 80 characters', () => {
		const rules = ( title ) =>
			validateStep( 'rules', draftOf( { title } ) );
		expect( rules( 'x'.repeat( 80 ) ) ).toEqual( {} );
		expect( rules( 'x'.repeat( 81 ) ) ).toHaveProperty( [ 'fbt.title' ] );
	} );

	it( 'needs a product page to show on before publishing, and only for a block', () => {
		const publish = ( anchors ) =>
			validateStep( 'publish', draftOf( { anchors } ) );
		expect( publish( [ 7 ] ) ).toEqual( {} );
		expect( publish( [] ) ).toEqual( {
			'fbt.anchors': 'Pick at least one product page to show this on.',
		} );
		expect( validateStep( 'publish', campaign() ) ).toEqual( {} );
		// The Publish step is a dialog, not a step: validateAll leaves it out.
		expect( validateAll( draftOf( { anchors: [] } ) ) ).toEqual( {} );
	} );

	it( 'sends each block field to the step that shows it', () => {
		expect( stepForPath( 'fbt.ids' ) ).toBe( 'products' );
		expect( stepForPath( 'fbt.source' ) ).toBe( 'products' );
		expect( stepForPath( 'fbt.max' ) ).toBe( 'discounts' );
		expect( stepForPath( 'fbt.title' ) ).toBe( 'discounts' );
		expect( stepForPath( 'fbt.anchors' ) ).toBe( 'publish' );
		expect( stepForPath( 'fbt.position' ) ).toBe( 'publish' );
	} );
} );
