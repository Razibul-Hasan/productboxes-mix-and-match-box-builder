import { __ } from '@wordpress/i18n';

/** The editor's three steps, in order. Publish is a dialog, not a step. */
export const STEPS = [ 'products', 'discounts', 'design' ];

/** Most undo snapshots kept. */
export const HISTORY_LIMIT = 50;

// Edits to the same field closer together than this are one undo step.
const COALESCE_MS = 1000;

/**
 * The step for a `step` query arg, including the 1.0 editor's five step names.
 *
 * @param {string|null} value Query arg value.
 * @return {string} products, discounts, design, publish or published.
 */
export function stepFromQuery( value ) {
	switch ( value ) {
		case 'basics':
			return 'design';
		case 'rules':
			return 'discounts';
		case 'products':
		case 'discounts':
		case 'design':
		case 'publish':
		case 'published':
			return value;
		default:
			return 'products';
	}
}

const MAX_CAPACITY = 48;
const MAX_PERCENT = 90;

/** What a curated set starts with; the server's default for older configs. */
export const CURATED_DEFAULTS = {
	discount_type: 'percent',
	value: 10,
	required: [],
};

/**
 * The curated section of a config, with defaults for anything missing.
 *
 * @param {Object} config Campaign config.
 * @return {{discount_type: string, value: number|string, required: number[]}} Curated rules.
 */
export function curatedOf( config ) {
	return { ...CURATED_DEFAULTS, ...( config.curated || {} ) };
}

/** What a product page block starts with; the server's default for older configs. */
export const FBT_DEFAULTS = {
	anchors: [],
	source: 'auto',
	ids: [],
	max: 3,
	position: 'after',
	title: '',
};

/** The longest block title the server keeps. */
export const FBT_TITLE_MAX = 80;

/**
 * The product page (fbt) section of a config, with defaults for anything missing.
 *
 * @param {Object} config Campaign config.
 * @return {{anchors: number[], source: string, ids: number[], max: number|string, position: string, title: string}} Block settings.
 */
export function fbtOf( config ) {
	return { ...FBT_DEFAULTS, ...( config.fbt || {} ) };
}

/** What a preference quiz starts with; the server's default for older configs. */
export const QUIZ_DEFAULTS = {
	questions: [],
	size: 3,
	fallback: [],
	pins: [],
	discount_type: 'percent',
	value: 10,
	intro: '',
};

/** The limits the server keeps a quiz to. */
export const QUIZ_LIMITS = {
	minAnswers: 2,
	maxQuestions: 5,
	maxAnswers: 6,
	maxSize: 6,
	maxTerms: 20,
	maxFallback: 20,
	maxPins: 20,
	maxPinProducts: 6,
	text: 160,
	label: 60,
};

/**
 * The quiz section of a config, with defaults for anything missing.
 *
 * @param {Object} config Campaign config.
 * @return {Object} { questions, size, fallback, pins, discount_type, value, intro }.
 */
export function quizOf( config ) {
	return { ...QUIZ_DEFAULTS, ...( config.quiz || {} ) };
}

/**
 * The next free id for a question ('q') or an answer ('a'): the prefix and the first number, from
 * one past the count, that no id uses yet. Like the server, so a saved id never changes.
 *
 * @param {string}   prefix q or a.
 * @param {string[]} used   Ids already taken.
 * @return {string} New id.
 */
export function nextQuizId( prefix, used ) {
	let number = used.length + 1;
	while ( used.includes( prefix + number ) ) {
		number++;
	}
	return prefix + number;
}

function answerIds( questions ) {
	return questions.flatMap( ( question ) =>
		question.answers.map( ( answer ) => answer.id )
	);
}

function blankAnswer( questions, extra = [] ) {
	return {
		id: nextQuizId( 'a', [ ...answerIds( questions ), ...extra ] ),
		label: '',
		image_id: 0,
		terms: [],
		price_min: 0,
		price_max: 0,
	};
}

/**
 * A quiz with one more question holding two empty answers, or the same quiz at the limit.
 *
 * @param {Object} quiz Quiz section.
 * @return {Object} { questions, pins }.
 */
export function addQuizQuestion( quiz ) {
	const { questions, pins } = quiz;
	if ( questions.length >= QUIZ_LIMITS.maxQuestions ) {
		return { questions, pins };
	}
	const first = blankAnswer( questions );
	const second = blankAnswer( questions, [ first.id ] );
	return {
		questions: [
			...questions,
			{
				id: nextQuizId(
					'q',
					questions.map( ( question ) => question.id )
				),
				text: '',
				answers: [ first, second ],
			},
		],
		pins,
	};
}

/**
 * A quiz without one question. Its answers also leave the fixed results, which keep one
 * answer for each question that is left.
 *
 * @param {Object} quiz  Quiz section.
 * @param {number} index Question index.
 * @return {Object} { questions, pins }.
 */
export function removeQuizQuestion( quiz, index ) {
	const gone = ( quiz.questions[ index ] || { answers: [] } ).answers.map(
		( answer ) => answer.id
	);
	return {
		questions: quiz.questions.filter( ( question, i ) => i !== index ),
		pins: quiz.pins
			.map( ( pin ) => ( {
				...pin,
				answers: pin.answers.filter( ( id ) => ! gone.includes( id ) ),
			} ) )
			.filter( ( pin ) => pin.answers.length > 0 ),
	};
}

/**
 * A quiz with a question moved to a new place.
 *
 * @param {Object} quiz Quiz section.
 * @param {number} from Index to take.
 * @param {number} to   Index to put it at.
 * @return {Object} { questions, pins }.
 */
export function moveQuizQuestion( quiz, from, to ) {
	return {
		questions: moveItem( quiz.questions, from, to ),
		pins: quiz.pins,
	};
}

/**
 * A quiz with one more empty answer on a question, or the same quiz at the limit.
 *
 * @param {Object} quiz  Quiz section.
 * @param {number} index Question index.
 * @return {Object} { questions, pins }.
 */
export function addQuizAnswer( quiz, index ) {
	const question = quiz.questions[ index ];
	if ( ! question || question.answers.length >= QUIZ_LIMITS.maxAnswers ) {
		return { questions: quiz.questions, pins: quiz.pins };
	}
	const answer = blankAnswer( quiz.questions );
	return {
		questions: quiz.questions.map( ( item, i ) =>
			i === index
				? { ...item, answers: [ ...item.answers, answer ] }
				: item
		),
		pins: quiz.pins,
	};
}

/**
 * A quiz without one answer, never fewer than two on a question. Fixed results that
 * used the answer are dropped.
 *
 * @param {Object} quiz     Quiz section.
 * @param {number} question Question index.
 * @param {number} answer   Answer index.
 * @return {Object} { questions, pins }.
 */
export function removeQuizAnswer( quiz, question, answer ) {
	const target = quiz.questions[ question ];
	if ( ! target || target.answers.length <= QUIZ_LIMITS.minAnswers ) {
		return { questions: quiz.questions, pins: quiz.pins };
	}
	const id = ( target.answers[ answer ] || {} ).id;
	return {
		questions: quiz.questions.map( ( item, i ) =>
			i === question
				? {
						...item,
						answers: item.answers.filter(
							( a, j ) => j !== answer
						),
				  }
				: item
		),
		pins: quiz.pins.filter( ( pin ) => ! pin.answers.includes( id ) ),
	};
}

/**
 * A quiz with an answer moved within its question.
 *
 * @param {Object} quiz     Quiz section.
 * @param {number} question Question index.
 * @param {number} from     Index to take.
 * @param {number} to       Index to put it at.
 * @return {Object} { questions, pins }.
 */
export function moveQuizAnswer( quiz, question, from, to ) {
	return {
		questions: quiz.questions.map( ( item, i ) =>
			i === question
				? { ...item, answers: moveItem( item.answers, from, to ) }
				: item
		),
		pins: quiz.pins,
	};
}

/** What the gift note options start with; the server's default for older configs. */
export const GIFT_NOTE_DEFAULTS = { names: false, hide_prices: false };

/**
 * The gift note options of a config, with defaults for anything missing.
 *
 * @param {Object} config Campaign config.
 * @return {{names: boolean, hide_prices: boolean}} Gift note options.
 */
export function giftNoteOf( config ) {
	return { ...GIFT_NOTE_DEFAULTS, ...( config.extras?.gift_note || {} ) };
}

/**
 * Set a value deep inside an object without changing the original. Numeric path
 * parts index arrays; every other part is an object key.
 *
 * @param {Object} source Object to copy.
 * @param {string} path   Dotted path such as `tiers.0.qty`.
 * @param {*}      value  New value.
 * @return {Object} Updated copy.
 */
export function setIn( source, path, value ) {
	const keys = path.split( '.' );
	const write = ( node, index ) => {
		const key = keys[ index ];
		const copy = Array.isArray( node ) ? node.slice() : { ...node };
		copy[ key ] =
			index === keys.length - 1
				? value
				: write(
						node && node[ key ] !== undefined ? node[ key ] : {},
						index + 1
				  );
		return copy;
	};
	return write( source, 0 );
}

/**
 * Read a number the shopper typed. Empty and non-numeric input is NaN.
 *
 * @param {*} value Raw value.
 * @return {number} Number or NaN.
 */
export function toNumber( value ) {
	if ( typeof value === 'number' ) {
		return value;
	}
	if ( typeof value !== 'string' || value.trim() === '' ) {
		return NaN;
	}
	return Number( value );
}

/**
 * Move one entry of a list to a new position.
 *
 * @param {Array}  list Original list.
 * @param {number} from Index to take.
 * @param {number} to   Index to put it at.
 * @return {Array} Reordered copy; the same list when nothing moves.
 */
export function moveItem( list, from, to ) {
	if (
		from === to ||
		from < 0 ||
		to < 0 ||
		from >= list.length ||
		to >= list.length
	) {
		return list;
	}
	const copy = list.slice();
	const [ item ] = copy.splice( from, 1 );
	copy.splice( to, 0, item );
	return copy;
}

const isWhole = ( n ) => Number.isFinite( n ) && Math.floor( n ) === n;

function snapshot( campaign ) {
	return {
		title: campaign.title,
		config: campaign.config,
	};
}

function same( a, b ) {
	return JSON.stringify( a ) === JSON.stringify( b );
}

export function initEditor( campaign ) {
	const copy = snapshot( campaign );
	return {
		saved: copy,
		draft: copy,
		dirty: false,
		past: [],
		future: [],
		lastKey: null,
		lastAt: 0,
	};
}

function withDraft( state, draft ) {
	return { ...state, draft, dirty: ! same( draft, state.saved ) };
}

// A change the merchant made: one undo snapshot, unless it continues the last edit.
function edit( state, draft, key, time ) {
	if ( same( draft, state.draft ) ) {
		return state;
	}
	const timed = typeof time === 'number';
	const continues =
		timed &&
		key !== null &&
		key === state.lastKey &&
		time - state.lastAt < COALESCE_MS;
	return {
		...withDraft( state, draft ),
		past: continues
			? state.past
			: [ ...state.past, state.draft ].slice( -HISTORY_LIMIT ),
		future: [],
		lastKey: timed ? key : null,
		lastAt: timed ? time : 0,
	};
}

/**
 * The editor's one reducer: the saved copy, the draft the merchant is editing,
 * whether they differ, and the undo and redo stacks (up to 50 snapshots each).
 * Edits to the same field within a second are one undo step when the action
 * carries a `time`.
 *
 * @param {Object} state  Current state.
 * @param {Object} action Action.
 * @return {Object} Next state.
 */
export function editorReducer( state, action ) {
	switch ( action.type ) {
		case 'set':
			return edit(
				state,
				{
					...state.draft,
					config: setIn(
						state.draft.config,
						action.path,
						action.value
					),
				},
				'set:' + action.path,
				action.time
			);
		case 'patch': {
			// Several fields in one edit, so one undo step undoes them together.
			let config = state.draft.config;
			Object.keys( action.values ).forEach( ( path ) => {
				config = setIn( config, path, action.values[ path ] );
			} );
			return edit(
				state,
				{ ...state.draft, config },
				'patch:' + Object.keys( action.values ).join( ',' ),
				action.time
			);
		}
		case 'title':
			return edit(
				state,
				{ ...state.draft, title: action.value },
				'title',
				action.time
			);
		case 'discard':
			return edit( state, state.saved, null );
		case 'undo': {
			if ( ! state.past.length ) {
				return state;
			}
			return {
				...withDraft( state, state.past[ state.past.length - 1 ] ),
				past: state.past.slice( 0, -1 ),
				future: [ state.draft, ...state.future ].slice(
					0,
					HISTORY_LIMIT
				),
				lastKey: null,
				lastAt: 0,
			};
		}
		case 'redo': {
			if ( ! state.future.length ) {
				return state;
			}
			return {
				...withDraft( state, state.future[ 0 ] ),
				past: [ ...state.past, state.draft ].slice( -HISTORY_LIMIT ),
				future: state.future.slice( 1 ),
				lastKey: null,
				lastAt: 0,
			};
		}
		case 'restore':
			// A draft kept in the browser from before a reload.
			return {
				...withDraft( state, action.draft ),
				past: [],
				future: [],
				lastKey: null,
				lastAt: 0,
			};
		case 'saved': {
			// The server's sanitized copy becomes the saved copy. Edits made while the
			// request was in flight stay in the draft. Undo history is kept.
			const saved = snapshot( action.campaign );
			const untouched = action.sent && same( state.draft, action.sent );
			return {
				...state,
				saved,
				draft: untouched ? saved : state.draft,
				dirty: untouched ? false : ! same( state.draft, saved ),
				lastKey: null,
				lastAt: 0,
			};
		}
		default:
			return state;
	}
}

// The payload a save sends.
export function payloadFor( draft ) {
	return { title: draft.title, config: draft.config };
}

/**
 * The record kept in `mmbb:editor:<id>`: the page picked for publishing and,
 * while there are unsaved edits, the draft and the save it started from.
 *
 * @param {number}      pageId Page picked for publishing.
 * @param {Object|null} draft  Unsaved draft, or null.
 * @param {string}      base   `modified` of the saved box the draft started from.
 * @return {string} JSON.
 */
export function draftRecord( pageId, draft, base ) {
	return JSON.stringify( draft ? { pageId, draft, base } : { pageId } );
}

/**
 * The unsaved draft kept in the browser, when it still belongs to the saved box.
 * A draft made before a later save (here or in another tab) is ignored.
 *
 * @param {string} raw      Stored JSON.
 * @param {Object} campaign Box from the server.
 * @return {Object|null} Draft ({ title, config }), or null.
 */
export function storedDraft( raw, campaign ) {
	let record;
	try {
		record = JSON.parse( raw );
	} catch ( e ) {
		return null;
	}
	if (
		! record ||
		typeof record !== 'object' ||
		record.base !== campaign.modified ||
		! record.draft ||
		typeof record.draft.title !== 'string' ||
		! record.draft.config ||
		typeof record.draft.config !== 'object'
	) {
		return null;
	}
	const draft = { title: record.draft.title, config: record.draft.config };
	return same( draft, snapshot( campaign ) ) ? null : draft;
}

// ---- Validation ------------------------------------------------------------

// The most items a shopper must pick: the largest size, the tiered minimum, or the bundle.
function neededItems( config ) {
	if ( config.type === 'fixed' ) {
		return Math.max(
			0,
			...config.sizes.map( ( s ) => toNumber( s.qty ) || 0 )
		);
	}
	if ( config.type === 'tiered' ) {
		return toNumber( config.box.min_items ) || 0;
	}
	if ( config.type === 'curated' ) {
		// A set is at least two items; each is taken once.
		return 2;
	}
	return toNumber( config.bundle.qty ) || 0;
}

// The most items a hand-picked list can supply; per-product caps are left out.
function reachableItems( config ) {
	const count = new Set( config.products.ids.map( Number ) ).size;
	if ( config.type === 'curated' ) {
		return count;
	}
	return config.box.allow_duplicates
		? count * Math.max( 1, toNumber( config.box.max_per_product ) || 1 )
		: count;
}

function validateRows( rows, key, config, errors, limit ) {
	const capacity = limit || toNumber( config.box.capacity );
	let seen = 0;
	rows.forEach( ( row, index ) => {
		const qty = toNumber( row.qty );
		const base = key + '.' + index;
		if ( ! isWhole( qty ) || qty < 1 ) {
			errors[ base + '.qty' ] = __(
				'Enter a whole number of items.',
				'productboxes-mix-and-match-box-builder'
			);
		} else if ( qty > capacity ) {
			errors[ base + '.qty' ] = limit
				? __(
						'Can’t be more than the block offers.',
						'productboxes-mix-and-match-box-builder'
				  )
				: __(
						'Can’t be more than the box holds.',
						'productboxes-mix-and-match-box-builder'
				  );
		} else if ( qty <= seen ) {
			errors[ base + '.qty' ] = __(
				'Needs more items than the row above.',
				'productboxes-mix-and-match-box-builder'
			);
		}
		if ( isWhole( qty ) && qty > seen ) {
			seen = qty;
		}

		const value = toNumber( row.value );
		if ( ! Number.isFinite( value ) || value <= 0 ) {
			errors[ base + '.value' ] = __(
				'Enter an amount above zero.',
				'productboxes-mix-and-match-box-builder'
			);
		} else if ( row.discount_type === 'percent' && value > MAX_PERCENT ) {
			errors[ base + '.value' ] = __(
				'Percent discounts go up to 90.',
				'productboxes-mix-and-match-box-builder'
			);
		}
	} );
}

function titleRules( draft, errors ) {
	if ( ! draft.title.trim() ) {
		errors.title = __(
			'Give the campaign a name.',
			'productboxes-mix-and-match-box-builder'
		);
	}
}

// Mirrors Config::active_questions(): a question a shopper is asked has a title and two labelled answers.
function activeQuestions( quiz ) {
	return quiz.questions.filter(
		( question ) =>
			String( question.text ).trim() !== '' &&
			question.answers.filter(
				( answer ) => String( answer.label ).trim() !== ''
			).length >= QUIZ_LIMITS.minAnswers
	);
}

const RULES = {
	basics( draft, errors ) {
		titleRules( draft, errors );
		RULES.schedule( draft, errors );
	},
	schedule( draft, errors ) {
		const { start, end } = draft.config.schedule;
		if ( start && end && new Date( end ) <= new Date( start ) ) {
			errors[ 'schedule.end' ] = __(
				'The end date must be after the start date.',
				'productboxes-mix-and-match-box-builder'
			);
		}
		const { countdown_days: days, countdown_end: countTo } =
			draft.config.schedule;
		if ( days > 0 && ! start && ! end && ! countTo ) {
			errors[ 'schedule.countdown_end' ] = __(
				'Pick when the countdown ends.',
				'productboxes-mix-and-match-box-builder'
			);
		}
	},
	products( draft, errors ) {
		const products = draft.config.products;
		if ( draft.config.type === 'quiz' ) {
			// A quiz takes its products from the answers; the products config does not apply.
			RULES.quizQuestions( draft, errors );
			return;
		}
		if ( draft.config.type === 'fbt' ) {
			// Suggestions live in config.fbt; the products config does not apply.
			const fbt = fbtOf( draft.config );
			if ( fbt.source === 'manual' && fbt.ids.length === 0 ) {
				errors[ 'fbt.ids' ] = __(
					'Pick the products to suggest, or let the plugin choose them for you.',
					'productboxes-mix-and-match-box-builder'
				);
			}
		} else if (
			draft.config.type === 'curated' &&
			products.source !== 'manual'
		) {
			errors[ 'products.source' ] = __(
				'A curated set uses the products you pick by hand.',
				'productboxes-mix-and-match-box-builder'
			);
		} else if (
			products.source === 'manual' &&
			products.ids.length === 0
		) {
			errors[ 'products.ids' ] = __(
				'Pick at least one product.',
				'productboxes-mix-and-match-box-builder'
			);
		} else if (
			products.source !== 'manual' &&
			products.term_ids.length === 0
		) {
			errors[ 'products.term_ids' ] = __(
				'Pick at least one category or tag.',
				'productboxes-mix-and-match-box-builder'
			);
		}
	},
	rules( draft, errors ) {
		const { config } = draft;
		if ( config.type === 'fbt' ) {
			RULES.fbtRules( draft, errors );
			return;
		}
		if ( config.type === 'quiz' ) {
			RULES.quizResult( draft, errors );
			return;
		}
		const curated = config.type === 'curated';
		let capacity = toNumber( config.box.capacity );
		if ( curated ) {
			// A curated set holds one of each product; the box size is not a setting.
			capacity = Math.max( 1, reachableItems( config ) );
		} else if (
			! isWhole( capacity ) ||
			capacity < 1 ||
			capacity > MAX_CAPACITY
		) {
			errors[ 'box.capacity' ] = __(
				'Enter a number from 1 to 48.',
				'productboxes-mix-and-match-box-builder'
			);
			return;
		}
		if ( config.type === 'tiered' ) {
			const minimum = toNumber( config.box.min_items );
			if ( ! isWhole( minimum ) || minimum < 1 || minimum > capacity ) {
				errors[ 'box.min_items' ] = __(
					'Enter a number from 1 up to what the box holds.',
					'productboxes-mix-and-match-box-builder'
				);
			}
			if ( config.tiers.length === 0 ) {
				errors.tiers = __(
					'Add at least one discount tier.',
					'productboxes-mix-and-match-box-builder'
				);
			}
			validateRows( config.tiers, 'tiers', config, errors );
		}
		if ( config.type === 'fixed' ) {
			if ( config.sizes.length === 0 ) {
				errors.sizes = __(
					'Add at least one box size.',
					'productboxes-mix-and-match-box-builder'
				);
			}
			validateRows( config.sizes, 'sizes', config, errors );
		}
		if ( config.type === 'bundle' ) {
			const qty = toNumber( config.bundle.qty );
			if ( ! isWhole( qty ) || qty < 1 || qty > capacity ) {
				errors[ 'bundle.qty' ] = __(
					'Enter a number from 1 up to what the box holds.',
					'productboxes-mix-and-match-box-builder'
				);
			}
			const price = toNumber( config.bundle.price );
			if ( ! Number.isFinite( price ) || price <= 0 ) {
				errors[ 'bundle.price' ] = __(
					'Set a bundle price above zero.',
					'productboxes-mix-and-match-box-builder'
				);
			}
		}
		if ( curated ) {
			const { discount_type: kind, value: raw } = curatedOf( config );
			const value = toNumber( raw );
			if ( ! Number.isFinite( value ) || value <= 0 ) {
				errors[ 'curated.value' ] = __(
					'Set a discount above zero for the full set.',
					'productboxes-mix-and-match-box-builder'
				);
			} else if ( kind === 'percent' && value > MAX_PERCENT ) {
				errors[ 'curated.value' ] = __(
					'Percent discounts go up to 90.',
					'productboxes-mix-and-match-box-builder'
				);
			}
		} else if ( config.box.allow_duplicates ) {
			const max = toNumber( config.box.max_per_product );
			if ( ! isWhole( max ) || max < 1 || max > capacity ) {
				errors[ 'box.max_per_product' ] = __(
					'Enter a number from 1 up to what the box holds.',
					'productboxes-mix-and-match-box-builder'
				);
			}
		}
		// Mirrors Config::validate(): a hand-picked list that can never fill the box.
		if (
			config.products.source === 'manual' &&
			config.products.ids.length > 0 &&
			neededItems( config ) > reachableItems( config )
		) {
			errors[ 'box.allow_duplicates' ] = curated
				? __(
						'A set needs at least two products. Pick more products.',
						'productboxes-mix-and-match-box-builder'
				  )
				: __(
						'The picked products can’t fill this box. Pick more products, or allow more of each one.',
						'productboxes-mix-and-match-box-builder'
				  );
		}
		const wrap = config.extras.gift_wrap;
		if ( wrap.enabled ) {
			const fee = toNumber( wrap.fee );
			if ( ! Number.isFinite( fee ) || fee < 0 ) {
				errors[ 'extras.gift_wrap.fee' ] = __(
					'Enter a fee of zero or more.',
					'productboxes-mix-and-match-box-builder'
				);
			}
		}
		const freeGift = config.extras.free_gift;
		if ( freeGift && freeGift.enabled ) {
			if ( ! freeGift.product_id ) {
				errors[ 'extras.free_gift.product_id' ] = __(
					'Pick the product to give away.',
					'productboxes-mix-and-match-box-builder'
				);
			}
			const min = toNumber( freeGift.min_items );
			if ( ! isWhole( min ) || min < 1 || min > capacity ) {
				errors[ 'extras.free_gift.min_items' ] = __(
					'Enter a number from 1 up to what the box holds.',
					'productboxes-mix-and-match-box-builder'
				);
			}
		}
	},
	// Same codes as Config::validate(): quiz_no_questions and quiz_answer_label.
	quizQuestions( draft, errors ) {
		const quiz = quizOf( draft.config );
		if ( activeQuestions( quiz ).length === 0 ) {
			errors[ 'quiz.questions' ] = __(
				'Add at least one question with a title and two answers.',
				'productboxes-mix-and-match-box-builder'
			);
		}
		quiz.questions.forEach( ( question, qi ) => {
			question.answers.forEach( ( answer, ai ) => {
				if ( String( answer.label ).trim() === '' ) {
					errors[
						'quiz.questions.' + qi + '.answers.' + ai + '.label'
					] = __(
						'Give every answer a label.',
						'productboxes-mix-and-match-box-builder'
					);
				}
			} );
		} );
	},
	// The size of the result is a menu, so only the full-set discount can be wrong (discount_required).
	quizResult( draft, errors ) {
		const { discount_type: kind, value: raw } = quizOf( draft.config );
		const value = toNumber( raw );
		if ( ! Number.isFinite( value ) || value <= 0 ) {
			errors[ 'quiz.value' ] = __(
				'Set a discount above zero for the full set.',
				'productboxes-mix-and-match-box-builder'
			);
		} else if ( kind === 'percent' && value > MAX_PERCENT ) {
			errors[ 'quiz.value' ] = __(
				'Percent discounts go up to 90.',
				'productboxes-mix-and-match-box-builder'
			);
		}
	},
	// A product page block: tiers count the page's product plus up to `max` suggestions.
	fbtRules( draft, errors ) {
		const { config } = draft;
		const fbt = fbtOf( config );
		const max = toNumber( fbt.max );
		if ( ! isWhole( max ) || max < 2 || max > 4 ) {
			errors[ 'fbt.max' ] = __(
				'Choose 2, 3 or 4.',
				'productboxes-mix-and-match-box-builder'
			);
		}
		if ( String( fbt.title ).length > FBT_TITLE_MAX ) {
			errors[ 'fbt.title' ] = __(
				'Keep the title to 80 characters.',
				'productboxes-mix-and-match-box-builder'
			);
		}
		const tiers = config.tiers || [];
		if ( tiers.length === 0 ) {
			errors.tiers = __(
				'Add at least one discount tier.',
				'productboxes-mix-and-match-box-builder'
			);
		}
		validateRows(
			tiers,
			'tiers',
			config,
			errors,
			isWhole( max ) ? 1 + max : 5
		);
	},
	discounts( draft, errors ) {
		RULES.schedule( draft, errors );
		RULES.rules( draft, errors );
	},
	design( draft, errors ) {
		titleRules( draft, errors );
	},
	// Publishing has no fields of its own, except the pages a product page block shows on.
	publish( draft, errors ) {
		if (
			draft.config.type === 'fbt' &&
			fbtOf( draft.config ).anchors.length === 0
		) {
			errors[ 'fbt.anchors' ] = __(
				'Pick at least one product page to show this on.',
				'productboxes-mix-and-match-box-builder'
			);
		}
	},
};

/**
 * Inline errors for one step.
 *
 * @param {string} step  products, discounts or design (or the 1.0 names basics, rules).
 * @param {Object} draft The draft ({ title, config }).
 * @return {Object} Messages keyed by field path. Empty when the step is valid.
 */
export function validateStep( step, draft ) {
	const errors = {};
	if ( RULES[ step ] ) {
		RULES[ step ]( draft, errors );
	}
	return errors;
}

/**
 * Errors for every step that has any.
 *
 * @param {Object} draft The draft.
 * @return {Object} Step name to errors, only for steps with errors.
 */
export function validateAll( draft ) {
	const out = {};
	STEPS.forEach( ( step ) => {
		const errors = validateStep( step, draft );
		if ( Object.keys( errors ).length ) {
			out[ step ] = errors;
		}
	} );
	return out;
}

/**
 * Which step shows a field path from the server.
 *
 * @param {string} path Config path such as `tiers.1.qty`.
 * @return {string} Step name; `publish` for the pages of a product page block.
 */
export function stepForPath( path ) {
	if ( path === 'title' || path.indexOf( 'design' ) === 0 ) {
		return 'design';
	}
	if (
		path.indexOf( 'products' ) === 0 ||
		path.indexOf( 'quiz.questions' ) === 0 ||
		path === 'fbt.ids' ||
		path === 'fbt.source'
	) {
		return 'products';
	}
	if ( path === 'fbt.anchors' || path === 'fbt.position' ) {
		return 'publish';
	}
	return 'discounts';
}

/**
 * A step can be opened when every step before it is valid, so the merchant can
 * go back to finished steps and forward as far as they have completed.
 *
 * @param {number} index Step index.
 * @param {Object} draft The draft.
 * @return {boolean} Whether the step can be opened.
 */
export function canOpenStep( index, draft ) {
	for ( let i = 0; i < index; i++ ) {
		if ( Object.keys( validateStep( STEPS[ i ], draft ) ).length ) {
			return false;
		}
	}
	return true;
}
