import {
	boxDetails,
	boxSummary,
	boxTypeTitle,
	canPause,
	fbtPageCount,
	formatPercent,
	formatShortDate,
	placementInfo,
	scheduleLabel,
	statusInfo,
	typeLabel,
	typeSummary,
} from '../../../src/admin/format';

const money = ( minor ) => '$' + ( minor / 100 ).toFixed( 2 );
const now = new Date( '2026-10-19T12:00:00Z' );
const dates = { locale: 'en-US', timezone: 'UTC', now };

describe( 'admin formatting', () => {
	it( 'summarizes each campaign type', () => {
		expect(
			typeSummary( { type: 'tiered', box: { capacity: 12 } }, money, 2 )
		).toBe( 'Buy more, save more · up to 12' );
		expect(
			typeSummary(
				{ type: 'fixed', sizes: [ { qty: 4 }, { qty: 6 } ] },
				money,
				2
			)
		).toBe( 'Build a box · 4 / 6' );
		expect(
			typeSummary(
				{ type: 'bundle', bundle: { qty: 3, price: 18 } },
				money,
				2
			)
		).toBe( 'X for $Y deal · any 3 for $18.00' );
		expect(
			typeSummary(
				{
					type: 'curated',
					curated: { discount_type: 'percent', value: 10 },
				},
				money,
				2
			)
		).toBe( 'Product bundle · Full set saves 10%' );
	} );

	it( 'names and summarizes a curated set', () => {
		const set = ( curated, ids = [ 1, 2, 3 ] ) => ( {
			type: 'curated',
			curated,
			products: { ids },
		} );
		expect( typeLabel( 'curated' ) ).toBe( 'Product bundle' );
		expect( boxTypeTitle( 'curated' ) ).toBe( 'Product bundle' );
		expect(
			boxSummary(
				set( { discount_type: 'percent', value: 10 } ),
				money,
				2
			)
		).toBe( 'Product bundle · Full set saves 10%' );
		expect(
			boxSummary(
				set( { discount_type: 'fixed_amount', value: 5 } ),
				money,
				2
			)
		).toBe( 'Product bundle · Full set saves $5.00' );
		expect(
			boxSummary(
				set( { discount_type: 'box_price', value: 20 } ),
				money,
				2
			)
		).toBe( 'Product bundle · Full set for $20.00' );
		expect( boxDetails( set( {} ) ) ).toBe( 'Set of 3 items' );
		expect( boxDetails( set( {}, [ 1 ] ) ) ).toBe( 'Set of 1 item' );
	} );

	it( 'formats dates on the store clock and adds the year only when needed', () => {
		expect( formatShortDate( '2026-11-01T00:00:00Z', dates ) ).toBe(
			'Nov 1'
		);
		expect( formatShortDate( '2027-01-05T00:00:00Z', dates ) ).toBe(
			'Jan 5, 2027'
		);
		expect(
			formatShortDate( '2026-11-01T01:00:00Z', {
				...dates,
				timezone: 'America/New_York',
			} )
		).toBe( 'Oct 31' );
		expect(
			formatShortDate( '2026-11-01T23:00:00Z', {
				...dates,
				timezone: '+02:00',
			} )
		).toBe( 'Nov 2' );
		expect( formatShortDate( 'nonsense', dates ) ).toBe( '' );
	} );

	it( 'labels schedules', () => {
		const campaign = ( schedule, status = 'active' ) => ( {
			status,
			config: { schedule },
		} );
		expect(
			scheduleLabel(
				campaign( {
					start: '2026-11-01T00:00:00Z',
					end: '2026-12-24T00:00:00Z',
				} ),
				dates
			)
		).toBe( 'Nov 1 – Dec 24' );
		expect(
			scheduleLabel(
				campaign( { start: '2026-11-15T00:00:00Z', end: null } ),
				dates
			)
		).toBe( 'Starts Nov 15' );
		expect(
			scheduleLabel(
				campaign( { start: null, end: '2026-11-15T00:00:00Z' } ),
				dates
			)
		).toBe( 'Until Nov 15' );
		expect(
			scheduleLabel( campaign( { start: null, end: null } ), dates )
		).toBe( 'Always on' );
		expect(
			scheduleLabel(
				campaign( { start: null, end: null }, 'draft' ),
				dates
			)
		).toBe( 'Not scheduled' );
	} );

	it( 'pairs every status with a word and a tone', () => {
		expect( statusInfo( 'active' ) ).toEqual( {
			tone: 'success',
			label: 'Active',
		} );
		expect( statusInfo( 'ending_soon' ).tone ).toBe( 'warning' );
		expect( statusInfo( 'scheduled' ).tone ).toBe( 'info' );
		expect( statusInfo( 'ended' ).label ).toBe( 'Ended' );
		expect( canPause( 'active' ) ).toBe( true );
		expect( canPause( 'scheduled' ) ).toBe( true );
		expect( canPause( 'draft' ) ).toBe( false );
		expect( canPause( 'ended' ) ).toBe( false );
	} );

	it( 'shows placement as a path, the shortcode, or a warning', () => {
		expect(
			placementInfo( {
				method: 'block',
				page_url: 'https://shop.test/holiday-box/',
				page_title: 'Holiday',
			} )
		).toEqual( { kind: 'page', text: '/holiday-box/' } );
		expect(
			placementInfo( {
				method: 'shortcode',
				shortcode: '[mmbb_box id="11"]',
			} )
		).toEqual( { kind: 'code', text: '[mmbb_box id="11"]' } );
		expect( placementInfo( { method: 'none' } ).kind ).toBe( 'none' );
	} );

	it( 'shows a dash where there is no conversion yet', () => {
		expect( formatPercent( 0, 'en-US' ) ).toBe( '—' );
		expect( formatPercent( 9.2, 'en-US' ) ).toBe( '9.2%' );
	} );

	it( 'names and summarizes a preference quiz', () => {
		const quiz = ( extra = {} ) => ( {
			type: 'quiz',
			quiz: {
				questions: [ {}, {}, {} ],
				discount_type: 'percent',
				value: 10,
				...extra,
			},
		} );
		expect( boxTypeTitle( 'quiz' ) ).toBe( 'Product finder quiz' );
		expect( typeLabel( 'quiz' ) ).toBe( 'Product finder quiz' );
		expect( boxSummary( quiz(), money, 2 ) ).toBe(
			'Product finder quiz · 3 questions · 10% off the set'
		);
		expect( typeSummary( quiz(), money, 2 ) ).toBe(
			'Product finder quiz · 3 questions · 10% off the set'
		);
		expect( boxDetails( quiz() ) ).toBe( '3 questions · 10% off the set' );
		expect( boxDetails( quiz( { questions: [ {} ], value: 15 } ) ) ).toBe(
			'1 question · 15% off the set'
		);
		expect(
			boxSummary(
				quiz( { discount_type: 'fixed_amount', value: 5 } ),
				money,
				2
			)
		).toBe( 'Product finder quiz · 3 questions · $5.00 off the set' );
		expect(
			boxDetails( quiz( { discount_type: 'fixed_amount', value: 5 } ) )
		).toBe( '3 questions · Amount off the set' );
	} );

	it( 'names and summarizes a product page block', () => {
		const block = ( anchors, discount = 'percent' ) => ( {
			type: 'fbt',
			fbt: { anchors },
			tiers: [
				{ qty: 2, discount_type: discount, value: 5 },
				{ qty: 3, discount_type: discount, value: 10 },
				{ qty: 4, discount_type: discount, value: 15 },
			],
		} );
		expect( boxTypeTitle( 'fbt' ) ).toBe( 'Frequently bought together' );
		expect( typeLabel( 'fbt' ) ).toBe( 'Frequently bought together' );
		expect( boxSummary( block( [ 1 ] ), money, 2 ) ).toBe(
			'Frequently bought together · 5 / 10 / 15% off'
		);
		expect( typeSummary( block( [ 1 ] ), money, 2 ) ).toBe(
			'Frequently bought together · 5 / 10 / 15% off'
		);
		expect( boxSummary( block( [ 1 ], 'fixed_amount' ), money, 2 ) ).toBe(
			'Frequently bought together'
		);
		expect( boxDetails( block( [ 1, 2 ] ) ) ).toBe(
			'On 2 product pages · 5 / 10 / 15% off'
		);
		expect( boxDetails( block( [ 1 ] ) ) ).toBe(
			'On 1 product page · 5 / 10 / 15% off'
		);
		expect( boxDetails( block( [] ) ) ).toBe(
			'On 0 product pages · 5 / 10 / 15% off'
		);
		expect( fbtPageCount( block( [ 4, 5, 6 ] ) ) ).toBe( 3 );
		expect( fbtPageCount( { type: 'fbt' } ) ).toBe( 0 );
	} );
} );
