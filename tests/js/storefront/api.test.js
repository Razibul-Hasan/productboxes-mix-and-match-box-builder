import { addBoxToCart, fetchQuizResult } from '../../../src/storefront/api';

const cart = {
	nonce: 'old',
	addUrl: '/?wc-ajax=mmbb_add_box',
	cartUrl: '/cart/',
};
const base = {
	cart,
	campaignId: 7,
	rows: [ { product_id: 3, variation_id: 0, qty: 2 } ],
	size: 0,
	gift: { enabled: true, message: 'Hi' },
};
const reply = ( json ) => ( { json: () => Promise.resolve( json ) } );
const expired = {
	success: false,
	data: { code: 'mmbb_nonce_expired', message: 'Expired' },
};
const bodyOf = ( fetchImpl, call ) =>
	new URLSearchParams( fetchImpl.mock.calls[ call ][ 1 ].body.toString() );

describe( 'addBoxToCart', () => {
	it( 'sends the picks and never a price', async () => {
		const fetchImpl = jest
			.fn()
			.mockResolvedValue(
				reply( { success: true, data: { cart_url: '/c/' } } )
			);
		const out = await addBoxToCart( {
			...base,
			editKey: 'abc',
			fetchImpl,
		} );
		expect( out ).toEqual( { ok: true, cartUrl: '/c/', nonce: 'old' } );
		const params = bodyOf( fetchImpl, 0 );
		expect( params.get( 'items[0][qty]' ) ).toBe( '2' );
		expect( params.get( 'gift[enabled]' ) ).toBe( '1' );
		expect( params.get( 'edit_key' ) ).toBe( 'abc' );
		expect( params.toString() ).not.toMatch( /price/ );
	} );

	it( 'reports an expired nonce without asking for a new one', async () => {
		const fetchImpl = jest.fn().mockResolvedValue( reply( expired ) );
		const out = await addBoxToCart( { ...base, fetchImpl } );
		expect( out ).toEqual( {
			ok: false,
			code: 'mmbb_nonce_expired',
			message: 'Expired',
		} );
		expect( fetchImpl ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'returns the server message for other errors', async () => {
		const fetchImpl = jest.fn().mockResolvedValue(
			reply( {
				success: false,
				data: { code: 'out_of_stock', message: 'Sold out' },
			} )
		);
		expect( await addBoxToCart( { ...base, fetchImpl } ) ).toEqual( {
			ok: false,
			code: 'out_of_stock',
			message: 'Sold out',
		} );
		expect( fetchImpl ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'reports a network failure', async () => {
		const fetchImpl = jest.fn().mockRejectedValue( new Error( 'offline' ) );
		const out = await addBoxToCart( { ...base, fetchImpl } );
		expect( out.ok ).toBe( false );
		expect( out.code ).toBe( 'network' );
	} );
} );

describe( 'addBoxToCart with a quiz', () => {
	it( 'sends the answer ids as quiz[]', async () => {
		const fetchImpl = jest
			.fn()
			.mockResolvedValue( reply( { success: true, data: {} } ) );
		await addBoxToCart( { ...base, quiz: [ 'a1', 'a4' ], fetchImpl } );
		expect( bodyOf( fetchImpl, 0 ).getAll( 'quiz[]' ) ).toEqual( [
			'a1',
			'a4',
		] );
	} );

	it( 'sends no quiz field for other boxes', async () => {
		const fetchImpl = jest
			.fn()
			.mockResolvedValue( reply( { success: true, data: {} } ) );
		await addBoxToCart( { ...base, fetchImpl } );
		expect( bodyOf( fetchImpl, 0 ).has( 'quiz[]' ) ).toBe( false );
	} );
} );

describe( 'fetchQuizResult', () => {
	const quizCart = {
		quizResultUrl: '/?wc-ajax=mmbb_quiz_result',
		quizNonce: 'qn',
	};

	it( 'posts the answers in order and returns the rows', async () => {
		const products = [ { id: 1 }, { id: 2 } ];
		const fetchImpl = jest
			.fn()
			.mockResolvedValue(
				reply( { success: true, data: { products, set_size: 2 } } )
			);
		const out = await fetchQuizResult( {
			cart: quizCart,
			campaignId: 7,
			answers: [ 'a1', 'a4' ],
			fetchImpl,
		} );
		expect( out ).toEqual( { ok: true, products, setSize: 2 } );
		expect( fetchImpl.mock.calls[ 0 ][ 0 ] ).toBe( quizCart.quizResultUrl );
		const params = bodyOf( fetchImpl, 0 );
		expect( params.get( 'nonce' ) ).toBe( 'qn' );
		expect( params.get( 'campaign_id' ) ).toBe( '7' );
		expect( params.getAll( 'answers[]' ) ).toEqual( [ 'a1', 'a4' ] );
	} );

	it( 'returns the server message, including an expired nonce', async () => {
		const fetchImpl = jest.fn().mockResolvedValue( reply( expired ) );
		expect(
			await fetchQuizResult( {
				cart: quizCart,
				campaignId: 7,
				answers: [],
				fetchImpl,
			} )
		).toEqual( {
			ok: false,
			code: 'mmbb_nonce_expired',
			message: 'Expired',
		} );
	} );

	it( 'reports a network failure and a page without the endpoint', async () => {
		const fetchImpl = jest.fn().mockRejectedValue( new Error( 'offline' ) );
		const args = { cart: quizCart, campaignId: 7, answers: [] };
		expect( ( await fetchQuizResult( { ...args, fetchImpl } ) ).code ).toBe(
			'network'
		);
		expect(
			( await fetchQuizResult( { ...args, cart: {}, fetchImpl } ) ).code
		).toBe( 'unavailable' );
	} );
} );
