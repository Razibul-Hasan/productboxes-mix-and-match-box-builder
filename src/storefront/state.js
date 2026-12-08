import { quote } from '../shared/pricing';

/**
 * Builder state. The box is an ordered list of product ids, one entry per item, so
 * a slot's position never moves when another product's quantity changes.
 *
 * The reducer takes an `env` ({ config, products }) built once per payload. It
 * enforces capacity, per-product limits, duplicates and known stock; the server
 * checks all of it again.
 */

/**
 * Index the payload's products by id and read the rules from its config.
 *
 * @param {Object} payload Storefront payload.
 * @return {Object} { config, products (by id), list (payload order), hideSoldOut }.
 */
export function createEnv( payload ) {
	const products = {};
	const list = payload.products || [];
	list.forEach( ( product ) => {
		products[ product.id ] = product;
	} );
	return {
		config: payload.config,
		products,
		list,
		hideSoldOut: Boolean( payload.config.box.hide_sold_out ),
	};
}

/**
 * The first size of a Fixed box, or 0 for other types.
 *
 * @param {Object} config Public campaign config.
 * @return {number} Size.
 */
export function defaultSize( config ) {
	if ( config.type !== 'fixed' || ! config.sizes.length ) {
		return 0;
	}
	return Number( config.sizes[ 0 ].qty );
}

/**
 * How many items the box holds.
 *
 * @param {Object} config Public campaign config.
 * @param {number} size   Chosen size (Fixed box).
 * @return {number} Capacity.
 */
export function capacityFor( config, size ) {
	if ( config.type === 'fixed' ) {
		return Math.max( 0, Number( size ) || 0 );
	}
	if ( config.type === 'bundle' ) {
		return Number( config.bundle.qty );
	}
	if ( config.type === 'curated' ) {
		return Math.max( 0, Number( config.curated.set_size ) || 0 );
	}
	return Number( config.box.capacity );
}

/**
 * How many items the box holds beyond its capacity. Only a Fixed box can go over,
 * when the shopper switches to a smaller size; the box can't be added to the cart
 * until this is 0.
 *
 * @param {Object} env   Environment from createEnv().
 * @param {Object} state Builder state.
 * @return {number} Items to remove, 0 when the box fits.
 */
export function overBy( env, state ) {
	if ( env.config.type === 'curated' ) {
		return 0;
	}
	return Math.max(
		0,
		state.items.length - capacityFor( env.config, state.size )
	);
}

/**
 * The most of one product the box may hold. Mirrors Box_Rules::limit_for() and
 * adds the stock the page knows about.
 *
 * @param {Object} env Environment from createEnv().
 * @param {number} id  Product or variation id.
 * @return {number} Limit, 0 when the product cannot be added.
 */
export function limitFor( env, id ) {
	const product = env.products[ id ];
	if ( ! product ) {
		return 0;
	}
	const { box } = env.config;
	let limit = Number( box.max_per_product );
	if ( ! box.allow_duplicates ) {
		limit = 1;
	}
	const caps = env.config.caps || {};
	if ( caps[ id ] !== undefined ) {
		limit = Math.min( limit, Number( caps[ id ] ) );
	}
	limit = Math.max( 1, limit );
	if ( typeof product.stock === 'number' ) {
		limit = Math.min( limit, product.stock );
	}
	return limit;
}

/**
 * How many of a product are in the box.
 *
 * @param {number[]} items Box items.
 * @param {number}   id    Product or variation id.
 * @return {number} Count.
 */
export function countOf( items, id ) {
	return items.filter( ( entry ) => entry === id ).length;
}

/**
 * Expand `{ id, qty }` rows into the ordered item list.
 *
 * @param {Array} rows Rows.
 * @return {number[]} Items.
 */
export function expand( rows ) {
	const items = [];
	( rows || [] ).forEach( ( row ) => {
		const qty = Math.min( 99, Math.trunc( Number( row.qty ) || 0 ) );
		for ( let i = 0; i < qty; i++ ) {
			items.push( Number( row.id ) );
		}
	} );
	return items;
}

const NO_GIFT = { enabled: false, message: '' };

/** Most characters of a To or From name; the server cuts at the same length. */
export const MAX_GIFT_NAME = 40;

/**
 * Keep only the gift options the campaign offers. To and From go with the gift
 * message; "hide prices" starts on when the campaign offers it.
 *
 * @param {Object} config Public campaign config.
 * @param {Object} gift   Wanted { enabled, message, to, from, hide_prices }.
 * @return {Object} Allowed gift options.
 */
export function cleanGift( config, gift ) {
	const wanted = gift || NO_GIFT;
	const extras = config.extras || {};
	const note = extras.gift_note || {};
	const names = Boolean( extras.gift_message && note.names );
	const name = ( value ) =>
		names ? String( value || '' ).slice( 0, MAX_GIFT_NAME ) : '';
	return {
		enabled: Boolean(
			wanted.enabled && extras.gift_wrap && extras.gift_wrap.enabled
		),
		message: extras.gift_message
			? String( wanted.message || '' ).slice( 0, 200 )
			: '',
		to: name( wanted.to ),
		from: name( wanted.from ),
		hide_prices: Boolean(
			note.hide_prices &&
				( wanted.hide_prices === undefined || wanted.hide_prices )
		),
	};
}

const rowsByEnv = new WeakMap();

/**
 * The rows of a Curated set: the payload's products grouped by parent product, in
 * first-appearance order. The first option of a row is its default. A simple product
 * is a row with one option. Sold-out rows always show, even with 'hide sold out' on:
 * the server counts them in the set size, so the shopper must see why the full set
 * can't be taken.
 *
 * @param {Object} env Environment from createEnv().
 * @return {Array} List of { productId, options, required }, empty for other types.
 */
export function curatedRows( env ) {
	if ( env.config.type !== 'curated' ) {
		return [];
	}
	if ( rowsByEnv.has( env ) ) {
		return rowsByEnv.get( env );
	}
	const required = ( ( env.config.curated || {} ).required || [] ).map(
		Number
	);
	const grouped = new Map();
	( env.list || [] ).forEach( ( product ) => {
		const row = grouped.get( product.product_id ) || {
			productId: product.product_id,
			options: [],
			required: false,
		};
		row.options.push( product );
		row.required =
			row.required ||
			required.includes( Number( product.product_id ) ) ||
			required.includes( Number( product.id ) );
		grouped.set( product.product_id, row );
	} );
	const rows = Array.from( grouped.values() );
	rowsByEnv.set( env, rows );
	return rows;
}

/**
 * Whether a Curated row has an option in the set.
 *
 * @param {Object}   row   Row from curatedRows().
 * @param {number[]} items Box items.
 * @return {boolean} True when the row is on.
 */
export function rowIsOn( row, items ) {
	return row.options.some( ( option ) => items.includes( option.id ) );
}

// The option a row starts on: its first one that is not sold out, else its first.
function defaultOption( row ) {
	return (
		row.options.find( ( option ) => option.stock !== 0 ) || row.options[ 0 ]
	);
}

// Items in row order: the chosen option of each row that is on.
function curatedItems( rows, choice, isOn ) {
	return rows
		.filter( ( row ) => isOn( row ) )
		.map( ( row ) => choice[ row.productId ] );
}

function curatedReducer( state, action, env ) {
	const rows = curatedRows( env );
	const row = rows.find( ( entry ) => entry.productId === action.productId );
	switch ( action.type ) {
		case 'toggleRow': {
			if ( ! row ) {
				return state;
			}
			const on = Boolean( action.on );
			const was = rowIsOn( row, state.items );
			if ( on === was ) {
				return state;
			}
			const option = env.products[ state.choice[ row.productId ] ];
			if ( ( ! on && row.required ) || ( on && option.stock === 0 ) ) {
				return state;
			}
			return {
				...state,
				items: curatedItems( rows, state.choice, ( entry ) =>
					entry === row ? on : rowIsOn( entry, state.items )
				),
			};
		}
		case 'pickOption': {
			const option = row
				? row.options.find( ( entry ) => entry.id === action.id )
				: null;
			if ( ! option || option.stock === 0 ) {
				return state;
			}
			const choice = { ...state.choice, [ row.productId ]: option.id };
			return {
				...state,
				choice,
				items: curatedItems( rows, choice, ( entry ) =>
					rowIsOn( entry, state.items )
				),
			};
		}
		default:
			return state;
	}
}

function addOne( state, env, id ) {
	const capacity = capacityFor( env.config, state.size );
	if (
		state.items.length >= capacity ||
		countOf( state.items, id ) >= limitFor( env, id )
	) {
		return state;
	}
	return { ...state, items: [ ...state.items, id ] };
}

function removeLast( items, id, how ) {
	const next = items.slice();
	for ( let removed = 0; removed < how; removed++ ) {
		const at = next.lastIndexOf( id );
		if ( at === -1 ) {
			break;
		}
		next.splice( at, 1 );
	}
	return next;
}

/**
 * The state of an empty box.
 *
 * @param {Object} env Environment from createEnv().
 * @return {Object} State.
 */
export function emptyState( env ) {
	if ( env.config.type === 'curated' ) {
		const rows = curatedRows( env );
		const choice = {};
		rows.forEach( ( row ) => {
			choice[ row.productId ] = defaultOption( row ).id;
		} );
		return {
			items: curatedItems(
				rows,
				choice,
				( row ) => env.products[ choice[ row.productId ] ].stock !== 0
			),
			choice,
			size: 0,
			gift: cleanGift( env.config, NO_GIFT ),
		};
	}
	return {
		items: [],
		size: defaultSize( env.config ),
		gift: cleanGift( env.config, NO_GIFT ),
	};
}

// One pick per row, only known options that are in stock. Required rows are always on.
function restoreCurated( env, fresh, saved ) {
	const rows = curatedRows( env );
	const picked = {};
	( Array.isArray( saved.items ) ? saved.items : [] ).forEach( ( raw ) => {
		const id = Number( raw );
		const row = rows.find( ( entry ) =>
			entry.options.some( ( option ) => option.id === id )
		);
		if (
			row &&
			! picked[ row.productId ] &&
			env.products[ id ].stock !== 0
		) {
			picked[ row.productId ] = id;
		}
	} );
	if ( ! Object.keys( picked ).length ) {
		return fresh;
	}
	const choice = { ...fresh.choice };
	const savedChoice = saved.choice || {};
	rows.forEach( ( row ) => {
		const wanted = Number(
			picked[ row.productId ] || savedChoice[ row.productId ]
		);
		if ( row.options.some( ( option ) => option.id === wanted ) ) {
			choice[ row.productId ] = wanted;
		}
	} );
	const isOn = ( row ) =>
		Boolean( picked[ row.productId ] ) ||
		( row.required && env.products[ choice[ row.productId ] ].stock !== 0 );
	return {
		...fresh,
		choice,
		items: curatedItems( rows, choice, isOn ),
		gift: cleanGift( env.config, saved.gift ),
	};
}

/**
 * Build a state from saved picks (session storage, or a box being edited from the cart).
 * Anything the campaign no longer allows is dropped.
 *
 * @param {Object} env   Environment from createEnv().
 * @param {Object} saved { items: number[], size, gift }.
 * @return {Object} State.
 */
export function restore( env, saved ) {
	let state = emptyState( env );
	if ( ! saved ) {
		return state;
	}
	if ( env.config.type === 'curated' ) {
		return restoreCurated( env, state, saved );
	}
	if (
		env.config.type === 'fixed' &&
		env.config.sizes.some( ( row ) => Number( row.qty ) === saved.size )
	) {
		state = { ...state, size: Number( saved.size ) };
	}
	( Array.isArray( saved.items ) ? saved.items : [] ).forEach( ( id ) => {
		state = addOne( state, env, Number( id ) );
	} );
	return { ...state, gift: cleanGift( env.config, saved.gift ) };
}

/**
 * The reducer. Actions: add, setQty, removeAt, setSize, gift, reset. A Curated set
 * takes toggleRow, pickOption, gift and reset instead.
 *
 * @param {Object} state  Current state.
 * @param {Object} action Action.
 * @param {Object} env    Environment from createEnv().
 * @return {Object} Next state.
 */
export function reducer( state, action, env ) {
	if ( env.config.type === 'curated' ) {
		return action.type === 'gift' || action.type === 'reset'
			? reducerFor( state, action, env )
			: curatedReducer( state, action, env );
	}
	return reducerFor( state, action, env );
}

function reducerFor( state, action, env ) {
	switch ( action.type ) {
		case 'add':
			return addOne( state, env, action.id );
		case 'setQty': {
			const wanted = Math.max(
				0,
				Math.trunc( Number( action.qty ) || 0 )
			);
			const have = countOf( state.items, action.id );
			if ( wanted < have ) {
				return {
					...state,
					items: removeLast( state.items, action.id, have - wanted ),
				};
			}
			let next = state;
			for ( let i = have; i < wanted; i++ ) {
				const grown = addOne( next, env, action.id );
				if ( grown === next ) {
					break;
				}
				next = grown;
			}
			return next;
		}
		case 'removeAt':
			return {
				...state,
				items: state.items.filter(
					( _, index ) => index !== action.index
				),
			};
		case 'setSize': {
			const size = Number( action.size );
			if (
				env.config.type !== 'fixed' ||
				! env.config.sizes.some( ( row ) => Number( row.qty ) === size )
			) {
				return state;
			}
			// Keep every pick: the shopper chooses what to take out (see overBy()).
			return { ...state, size };
		}
		case 'gift':
			return {
				...state,
				gift: cleanGift( env.config, {
					...state.gift,
					...action.gift,
				} ),
			};
		case 'reset':
			return emptyState( env );
		default:
			return state;
	}
}

/**
 * Price the box with the same engine the server uses.
 *
 * @param {Object} env      Environment from createEnv().
 * @param {Object} state    Builder state.
 * @param {number} decimals Currency decimals.
 * @return {Object} Quote.
 */
export function priceBox( env, state, decimals ) {
	const rows = [];
	const seen = new Set();
	state.items.forEach( ( id ) => {
		if ( seen.has( id ) ) {
			return;
		}
		seen.add( id );
		const product = env.products[ id ];
		rows.push( {
			product_id: product.product_id,
			variation_id: product.variation_id,
			qty: countOf( state.items, id ),
			unit_price_minor: product.price,
		} );
	} );
	return quote( env.config, rows, {
		size: state.size,
		set_size:
			env.config.type === 'curated'
				? Number( env.config.curated.set_size )
				: undefined,
		gift_wrap: state.gift.enabled,
		decimals,
	} );
}

/**
 * The rows the add-to-cart endpoint takes.
 *
 * @param {Object} env   Environment from createEnv().
 * @param {Object} state Builder state.
 * @return {Array} List of { product_id, variation_id, qty }.
 */
export function cartRows( env, state ) {
	const rows = [];
	const seen = new Set();
	state.items.forEach( ( id ) => {
		if ( seen.has( id ) ) {
			return;
		}
		seen.add( id );
		const product = env.products[ id ];
		rows.push( {
			product_id: product.product_id,
			variation_id: product.variation_id,
			qty: countOf( state.items, id ),
		} );
	} );
	return rows;
}

/**
 * The date to count down to, when the campaign shows one. With an end date the
 * countdown shows once fewer than `countdown_days` days remain; an always-on
 * campaign counts to its own `countdown_end` until that time passes.
 *
 * @param {Object} schedule { end, countdown_days, countdown_end }.
 * @param {number} nowMs    Current time in milliseconds.
 * @return {string|null} ISO date, or null.
 */
export function countdownEnd( schedule, nowMs ) {
	if ( ! ( schedule.countdown_days > 0 ) ) {
		return null;
	}
	const target = schedule.end || schedule.countdown_end;
	const end = target ? Date.parse( target ) : NaN;
	if ( Number.isNaN( end ) || end <= nowMs ) {
		return null;
	}
	if ( ! schedule.end ) {
		return target;
	}
	return end - nowMs <= schedule.countdown_days * 86400000 ? target : null;
}

/**
 * The quantity of the highest tier a box of `count` items has reached (Tiered mix).
 *
 * @param {Object} config Public campaign config.
 * @param {number} count  Items in the box.
 * @return {number} Tier quantity, 0 when none.
 */
export function tierReached( config, count ) {
	if ( config.type !== 'tiered' ) {
		return 0;
	}
	return config.tiers.reduce(
		( best, tier ) =>
			tier.qty <= count && tier.qty > best ? Number( tier.qty ) : best,
		0
	);
}
