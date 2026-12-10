import { flowFor } from '../../../src/admin/editor/flow';

describe( 'flowFor', () => {
	it( 'gives every type the same three step ids and a publish stop', () => {
		[ 'tiered', 'fixed', 'bundle', 'curated', 'fbt', 'quiz' ].forEach(
			( type ) => {
				const flow = flowFor( type );
				expect( Object.keys( flow.steps ) ).toEqual( [
					'products',
					'discounts',
					'design',
				] );
				Object.values( flow.steps ).forEach( ( step ) => {
					expect( step.nav ).toBeTruthy();
					expect( step.title ).toBeTruthy();
					expect( step.intro ).toBeTruthy();
				} );
				expect( flow.steps.design.nav ).toBe( 'Look' );
				expect( flow.publish.nav ).toBe( 'Publish' );
			}
		);
	} );

	it( 'words each type for what it does', () => {
		expect( flowFor( 'fixed' ).steps.discounts.nav ).toBe( 'Box sizes' );
		expect( flowFor( 'bundle' ).steps.discounts.nav ).toBe(
			'Bundle price'
		);
		expect( flowFor( 'curated' ).steps.products.title ).toBe(
			'Build the set'
		);
		expect( flowFor( 'fbt' ).steps.products.nav ).toBe( 'Suggestions' );
		expect( flowFor( 'quiz' ).steps.discounts.title ).toBe(
			'Shape the result'
		);
	} );

	it( 'reads an unknown or missing type as tiered', () => {
		const tiered = flowFor( 'tiered' );
		expect( flowFor( 'mystery' ) ).toEqual( tiered );
		expect( flowFor( undefined ) ).toEqual( tiered );
		expect( tiered.steps.discounts.nav ).toBe( 'Discount' );
		expect( tiered.steps.products.title ).toBe( 'Pick the products' );
	} );
} );
