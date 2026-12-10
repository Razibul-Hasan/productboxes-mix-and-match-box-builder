import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import Builder from '../../../src/storefront/Builder';
import { addBoxToCart, fetchQuizResult } from '../../../src/storefront/api';
import { track } from '../../../src/storefront/track';

jest.mock( '../../../src/storefront/api', () => ( {
	addBoxToCart: jest.fn(),
	fetchQuizResult: jest.fn(),
} ) );

jest.mock( '../../../src/storefront/track', () => ( {
	track: jest.fn(),
	analyticsSession: jest.fn( () => '' ),
} ) );

const row = ( id, name, extra = {} ) => ( {
	id,
	product_id: id,
	variation_id: 0,
	name,
	meta: '',
	price: 1000,
	compare_at: 0,
	stock: null,
	image: null,
	categories: [],
	badge: null,
	url: `/product/${ id }/`,
	...extra,
} );

// $10.00 + $12.00 (was $15.00) + $8.00 = $30.00 before the 10% full-set discount.
const resultRows = () => [
	row( 21, 'Moisturiser', { price: 1000, description: 'Rich and soft.' } ),
	row( 22, 'Cleanser', { price: 1200, compare_at: 1500 } ),
	row( 23, 'Serum', { price: 800 } ),
];

const questions = () => [
	{
		id: 'q1',
		text: 'What would you like help with?',
		answers: [
			{
				id: 'a1',
				label: 'Cosmetics',
				image: {
					src: '/c.png',
					srcset: '',
					sizes: '',
					alt: 'Cosmetics',
				},
			},
			{ id: 'a2', label: 'Smoothies', image: null },
		],
	},
	{
		id: 'q2',
		text: 'Which colour do you reach for?',
		answers: [
			{ id: 'a3', label: 'Onyx', image: null },
			{ id: 'a4', label: 'Bone', image: null },
		],
	},
	{
		id: 'q3',
		text: 'How much would you like to spend?',
		answers: [
			{ id: 'a5', label: 'Keep it simple', image: null },
			{ id: 'a6', label: 'Treat me', image: null },
		],
	},
];

const payload = ( quiz = {} ) => ( {
	id: 9,
	title: 'Find your routine',
	status: 'active',
	preview: false,
	tracking: { url: '/events', nonce: 't' },
	config: {
		type: 'quiz',
		quiz: {
			questions: questions(),
			size: 3,
			intro: '',
			discount_type: 'percent',
			value: 10,
			...quiz,
		},
		box: {
			capacity: 3,
			min_items: 1,
			allow_duplicates: false,
			max_per_product: 1,
			hide_sold_out: false,
		},
		tiers: [],
		sizes: [],
		bundle: { qty: 3, price: 0 },
		extras: { gift_message: false, gift_wrap: { enabled: false, fee: 0 } },
		design: {
			headline: '',
			intro: '',
			sticker: '',
			show_stickers: true,
			show_ladder: true,
			theme: 'light',
			cta_label: '',
		},
		caps: {},
		schedule: { end: null, countdown_days: 0 },
	},
	view: { layout: 'panel', columns: 3, showHero: false },
	settings: {
		unlockToast: true,
		stickers: true,
		ctaLabel: '',
		emptyHint: '',
	},
	products: [],
	money: {
		symbol: '$',
		position: 'left',
		decimals: 2,
		decimalSeparator: '.',
		thousandSeparator: ',',
	},
	now: '2026-01-01T00:00:00Z',
	cart: {
		nonce: 'n',
		addUrl: '/add',
		cartUrl: '/cart/',
		quizResultUrl: '/quiz',
		quizNonce: 'q',
	},
	edit: null,
} );

const view = ( data = payload(), props = {} ) =>
	render( <Builder payload={ data } navigate={ jest.fn() } { ...props } /> );

const pick = ( name ) =>
	fireEvent.click( screen.getByRole( 'button', { name } ) );

// Answer all three questions with Cosmetics, Bone, Treat me.
const answerAll = () => {
	pick( 'Cosmetics' );
	pick( 'Bone' );
	pick( 'Treat me' );
};

const ready = () => ( {
	ok: true,
	products: resultRows(),
	setSize: 3,
} );

describe( 'quiz view', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		addBoxToCart.mockReset();
		fetchQuizResult.mockReset();
		fetchQuizResult.mockResolvedValue( ready() );
		track.mockClear();
	} );

	it( 'shows the first question with progress, counter and the default intro', () => {
		const { container } = view();
		const heading = screen.getByRole( 'heading', {
			name: 'What would you like help with?',
		} );
		expect( heading.getAttribute( 'tabindex' ) ).toBe( '-1' );
		expect( screen.getByText( 'Find your routine' ) ).toBeTruthy();
		expect( container.querySelectorAll( '.mmbb-quiz__seg' ) ).toHaveLength(
			3
		);
		expect(
			container.querySelectorAll( '.mmbb-quiz__seg.is-done' )
		).toHaveLength( 1 );
		expect(
			screen.getByRole( 'progressbar' ).getAttribute( 'aria-valuetext' )
		).toBe( 'Question 1 of 3' );
		expect( screen.getByText( 'Question 1 of 3' ) ).toBeTruthy();
		expect(
			screen.getByText(
				'3 quick questions, then a set picked from your answers.'
			)
		).toBeTruthy();
		expect( screen.queryByRole( 'button', { name: 'Back' } ) ).toBeNull();
		expect( screen.queryByRole( 'button', { name: 'Next' } ) ).toBeNull();
		// An answer with no picture shows its first letter.
		expect(
			screen.getByRole( 'button', { name: 'Smoothies' } ).textContent
		).toMatch( /^S/ );
		expect( container.querySelector( '.mmbb-quiz__art img' ) ).toBeTruthy();

		// A question with no pictures at all shows text cards, not a row of letters.
		pick( 'Cosmetics' );
		expect(
			screen.getByRole( 'button', { name: 'Onyx' } ).textContent
		).toBe( 'Onyx' );
		expect( container.querySelector( '.mmbb-quiz__letter' ) ).toBeNull();
		expect(
			container.querySelectorAll( '.mmbb-quiz__card.is-plain' )
		).toHaveLength( 2 );
	} );

	it( 'uses the owner’s intro, and the singular for one question', () => {
		const { unmount } = view( payload( { intro: 'Takes a minute.' } ) );
		expect( screen.getByText( 'Takes a minute.' ) ).toBeTruthy();
		unmount();
		view( payload( { questions: questions().slice( 0, 1 ) } ) );
		expect(
			screen.getByText(
				'1 quick question, then a set picked from your answers.'
			)
		).toBeTruthy();
	} );

	it( 'moves to the next question on a click, and Back keeps the earlier answer', () => {
		view();
		pick( 'Cosmetics' );
		expect(
			screen.getByRole( 'heading', {
				name: 'Which colour do you reach for?',
			} )
		).toBeTruthy();
		expect( screen.getByText( 'Question 2 of 3' ) ).toBeTruthy();
		// The intro shows on the first question only.
		expect(
			screen.queryByText(
				'3 quick questions, then a set picked from your answers.'
			)
		).toBeNull();
		fireEvent.click( screen.getByRole( 'button', { name: 'Back' } ) );
		expect(
			screen.getByRole( 'heading', {
				name: 'What would you like help with?',
			} )
		).toBeTruthy();
		expect(
			screen
				.getByRole( 'button', { name: 'Cosmetics' } )
				.getAttribute( 'aria-pressed' )
		).toBe( 'true' );
		expect(
			screen
				.getByRole( 'button', { name: 'Smoothies' } )
				.getAttribute( 'aria-pressed' )
		).toBe( 'false' );
	} );

	it( 'moves focus to the new question', () => {
		view();
		pick( 'Cosmetics' );
		expect( document.activeElement ).toBe(
			screen.getByRole( 'heading', {
				name: 'Which colour do you reach for?',
			} )
		);
	} );

	it( 'fetches the set with the answers in order and shows a loading state', async () => {
		let finish;
		fetchQuizResult.mockReturnValue(
			new Promise( ( resolve ) => {
				finish = resolve;
			} )
		);
		const { container } = view();
		answerAll();
		expect( fetchQuizResult ).toHaveBeenCalledTimes( 1 );
		const call = fetchQuizResult.mock.calls[ 0 ][ 0 ];
		expect( call.campaignId ).toBe( 9 );
		expect( call.answers ).toEqual( [ 'a1', 'a4', 'a6' ] );
		expect( call.cart.quizResultUrl ).toBe( '/quiz' );
		expect(
			screen.getByRole( 'heading', { name: 'Picked for you' } )
		).toBeTruthy();
		expect( container.querySelector( '[aria-busy="true"]' ) ).toBeTruthy();
		expect( screen.getByText( 'Finding your set…' ) ).toBeTruthy();
		expect( screen.queryByRole( 'checkbox' ) ).toBeNull();

		await act( async () => finish( ready() ) );
		expect( screen.getAllByRole( 'checkbox' ) ).toHaveLength( 3 );
		expect( container.querySelector( '[aria-busy="true"]' ) ).toBeNull();
	} );

	it( 'shows the result with ticked rows, chips, prices and links', async () => {
		const { container } = view();
		answerAll();
		expect( await screen.findByText( 'Moisturiser' ) ).toBeTruthy();
		screen
			.getAllByRole( 'checkbox' )
			.forEach( ( box ) => expect( box.checked ).toBe( true ) );
		expect(
			screen.getByText(
				'Based on your answers. Take the set together and save.'
			)
		).toBeTruthy();
		const chips = Array.from(
			container.querySelectorAll( '.mmbb-quiz__chip > span:first-child' )
		).map( ( chip ) => chip.textContent );
		expect( chips ).toEqual( [ 'Cosmetics', 'Bone', 'Treat me' ] );
		expect(
			screen.getByRole( 'link', { name: 'Serum' } ).getAttribute( 'href' )
		).toBe( '/product/23/' );
		expect( screen.getByText( 'Rich and soft.' ) ).toBeTruthy();
		// The sale row shows its old price struck through.
		const sale = container.querySelectorAll( '.mmbb-quiz__item s' );
		expect( sale ).toHaveLength( 1 );
		expect( sale[ 0 ].textContent ).toMatch( /\$15\.00/ );
	} );

	it( 'drops the save sentence when the set has no discount', async () => {
		view( payload( { value: 0 } ) );
		answerAll();
		await screen.findByText( 'Moisturiser' );
		expect( screen.getByText( 'Based on your answers.' ) ).toBeTruthy();
		expect( screen.queryByText( /saves/ ) ).toBeNull();
	} );

	it( 'discounts the full set, and drops it when a row is unticked', async () => {
		const { container } = view();
		answerAll();
		await screen.findByText( 'Moisturiser' );
		const old = () =>
			container.querySelector( '.mmbb-quiz__summary .mmbb-price__old' );
		const now = () =>
			container.querySelector( '.mmbb-quiz__summary .mmbb-price__now' );

		expect( screen.getByText( 'Taking all 3 saves 10%.' ) ).toBeTruthy();
		expect( old().textContent ).toMatch( /\$30\.00/ );
		expect( now().textContent ).toMatch( /\$27\.00/ );
		expect(
			screen.getByRole( 'button', { name: 'Add all 3 to cart' } )
		).toBeTruthy();

		fireEvent.click( screen.getAllByRole( 'checkbox' )[ 2 ] );
		expect( screen.getByText( 'Add the rest to save 10%' ) ).toBeTruthy();
		expect( old() ).toBeNull();
		expect( now().textContent ).toMatch( /\$22\.00/ );
		expect(
			screen.getByRole( 'button', { name: 'Add 2 to cart' } )
		).toBeTruthy();

		screen
			.getAllByRole( 'checkbox' )
			.filter( ( box ) => box.checked )
			.forEach( ( box ) => fireEvent.click( box ) );
		expect(
			screen.getByRole( 'button', { name: 'Choose at least one item' } )
				.disabled
		).toBe( true );
	} );

	it( 'takes a fixed amount off the full set', async () => {
		const { container } = view(
			payload( { discount_type: 'fixed_amount', value: 5 } )
		);
		answerAll();
		await screen.findByText( 'Moisturiser' );
		expect( screen.getByText( 'Taking all 3 saves $5.00.' ) ).toBeTruthy();
		expect(
			container.querySelector( '.mmbb-quiz__summary .mmbb-price__now' )
				.textContent
		).toMatch( /\$25\.00/ );
	} );

	it( 'changes one answer from the result and finds a new set without starting over', async () => {
		view();
		answerAll();
		await screen.findByText( 'Moisturiser' );
		fireEvent.click(
			screen.getByRole( 'button', {
				name: 'Change “Bone” (Which colour do you reach for?)',
			} )
		);
		expect(
			screen.getByRole( 'heading', {
				name: 'Which colour do you reach for?',
			} )
		).toBeTruthy();
		expect(
			screen
				.getByRole( 'button', { name: 'Bone' } )
				.getAttribute( 'aria-pressed' )
		).toBe( 'true' );
		pick( 'Onyx' );
		expect( fetchQuizResult ).toHaveBeenCalledTimes( 2 );
		expect( fetchQuizResult.mock.calls[ 1 ][ 0 ].answers ).toEqual( [
			'a1',
			'a3',
			'a6',
		] );
		expect(
			screen.getByRole( 'heading', { name: 'Picked for you' } )
		).toBeTruthy();
		expect( await screen.findByText( 'Moisturiser' ) ).toBeTruthy();
	} );

	it( 'goes back to the set unchanged from a question opened to change', async () => {
		view();
		answerAll();
		await screen.findByText( 'Moisturiser' );
		fireEvent.click(
			screen.getByRole( 'button', {
				name: 'Change “Cosmetics” (What would you like help with?)',
			} )
		);
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Back to your set' } )
		);
		expect( screen.getByText( 'Moisturiser' ) ).toBeTruthy();
		expect( fetchQuizResult ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'retakes the quiz from the first question with nothing kept', async () => {
		view();
		answerAll();
		await screen.findByText( 'Moisturiser' );
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Retake the quiz' } )
		);
		expect(
			screen.getByRole( 'heading', {
				name: 'What would you like help with?',
			} )
		).toBeTruthy();
		expect( screen.getByText( 'Question 1 of 3' ) ).toBeTruthy();
		expect(
			screen.queryAllByRole( 'button', { pressed: true } )
		).toHaveLength( 0 );
	} );

	it( 'adds the ticked items with the quiz answers', async () => {
		addBoxToCart.mockResolvedValue( { ok: true, cartUrl: '/cart/' } );
		const navigate = jest.fn();
		view( payload(), { navigate } );
		answerAll();
		await screen.findByText( 'Moisturiser' );
		fireEvent.click( screen.getAllByRole( 'checkbox' )[ 1 ] );
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Add 2 to cart' } )
		);
		await waitFor( () =>
			expect( navigate ).toHaveBeenCalledWith( '/cart/' )
		);
		const call = addBoxToCart.mock.calls[ 0 ][ 0 ];
		expect( call.campaignId ).toBe( 9 );
		expect( call.quiz ).toEqual( [ 'a1', 'a4', 'a6' ] );
		expect( call.rows ).toEqual( [
			{ product_id: 21, variation_id: 0, qty: 1 },
			{ product_id: 23, variation_id: 0, qty: 1 },
		] );
	} );

	it( 'shows a failed add to cart', async () => {
		addBoxToCart.mockResolvedValue( {
			ok: false,
			code: 'x',
			message: 'Out of stock.',
		} );
		view();
		answerAll();
		await screen.findByText( 'Moisturiser' );
		fireEvent.click(
			screen.getByRole( 'button', { name: 'Add all 3 to cart' } )
		);
		expect( await screen.findByText( 'Out of stock.' ) ).toBeTruthy();
	} );

	it( 'shows an error from the result endpoint and tries again', async () => {
		fetchQuizResult.mockResolvedValueOnce( {
			ok: false,
			code: 'network',
			message: 'We couldn’t load your set.',
		} );
		view();
		answerAll();
		expect(
			await screen.findByText( 'We couldn’t load your set.' )
		).toBeTruthy();
		fireEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );
		expect( await screen.findByText( 'Moisturiser' ) ).toBeTruthy();
		expect( fetchQuizResult ).toHaveBeenCalledTimes( 2 );
		expect( fetchQuizResult.mock.calls[ 1 ][ 0 ].answers ).toEqual( [
			'a1',
			'a4',
			'a6',
		] );
	} );

	it( 'only offers a reload when the page’s nonce has expired', async () => {
		fetchQuizResult.mockResolvedValue( {
			ok: false,
			code: 'mmbb_nonce_expired',
			message: 'This page is out of date. Reload it.',
		} );
		view();
		answerAll();
		expect(
			await screen.findByText( 'This page is out of date. Reload it.' )
		).toBeTruthy();
		expect(
			screen.queryByRole( 'button', { name: 'Try again' } )
		).toBeNull();
	} );

	it( 'tracks quiz_start on the first answer and quiz_complete when the result loads, once each', async () => {
		view();
		expect(
			track.mock.calls.filter( ( [ name ] ) =>
				name.startsWith( 'quiz_' )
			)
		).toHaveLength( 0 );
		pick( 'Cosmetics' );
		fireEvent.click( screen.getByRole( 'button', { name: 'Back' } ) );
		pick( 'Smoothies' );
		const names = () =>
			track.mock.calls
				.map( ( [ name ] ) => name )
				.filter( ( name ) => name.startsWith( 'quiz_' ) );
		expect( names() ).toEqual( [ 'quiz_start' ] );
		pick( 'Bone' );
		pick( 'Treat me' );
		await screen.findByText( 'Moisturiser' );
		expect( names() ).toEqual( [ 'quiz_start', 'quiz_complete' ] );
		expect( track ).toHaveBeenCalledWith( 'quiz_start', {
			campaignId: 9,
			tracking: { url: '/events', nonce: 't' },
		} );
	} );

	it( 'asks the preview’s own function for the result, with add to cart off', async () => {
		const quizResult = jest.fn().mockResolvedValue( {
			products: resultRows(),
			set_size: 3,
		} );
		view( payload(), { preview: true, quizResult } );
		answerAll();
		await screen.findByText( 'Moisturiser' );
		expect( quizResult ).toHaveBeenCalledWith( [ 'a1', 'a4', 'a6' ] );
		expect( fetchQuizResult ).not.toHaveBeenCalled();
		const button = screen.getByRole( 'button', {
			name: 'Add all 3 to cart',
		} );
		expect( button.disabled ).toBe( false );
		fireEvent.click( button );
		expect( addBoxToCart ).not.toHaveBeenCalled();
		expect(
			screen.getByText( 'Add to cart is turned off in the editor.' )
		).toBeTruthy();
	} );

	it( 'says results show on the live page in a preview without a result function', async () => {
		view( payload(), { preview: true } );
		answerAll();
		expect(
			await screen.findByText( 'Results show on your live page.' )
		).toBeTruthy();
		expect( fetchQuizResult ).not.toHaveBeenCalled();
		expect(
			screen.queryByRole( 'button', { name: 'Try again' } )
		).toBeNull();
	} );

	it( 'leaves other types on their own view', () => {
		const data = payload();
		data.config.type = 'tiered';
		data.products = [ row( 1, 'Cookie' ), row( 2, 'Tea' ) ];
		const { container } = view( data );
		expect( container.querySelector( '.mmbb-quiz' ) ).toBeNull();
		expect( container.querySelector( '.mmbb-builder__grid' ) ).toBeTruthy();
	} );
} );
