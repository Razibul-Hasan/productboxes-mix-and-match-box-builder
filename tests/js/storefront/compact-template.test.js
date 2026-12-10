import { render } from '@testing-library/react';
import Compact from '../../../src/storefront/templates/Compact';

const context = ( extra = {} ) => ( {
	headline: 'Coffee Box',
	intro: '',
	count: 0,
	capacity: 3,
	tiers: [],
	...extra,
} );

describe( 'Compact template', () => {
	it( 'shows no deal badge when the box has no tiers', () => {
		const { container } = render(
			<Compact context={ context() }>
				<p>Body</p>
			</Compact>
		);
		expect( container.querySelector( '.mmbb-compact__deal' ) ).toBeNull();
		expect( container.textContent ).not.toMatch( /next deal/ );
		expect( container.querySelector( 'h2' ).textContent ).toBe(
			'Coffee Box'
		);
	} );

	it( 'badges the next tier, then the reached one', () => {
		const tiers = [ { qty: 2, label: '10% off' } ];
		const { container, rerender } = render(
			<Compact context={ context( { tiers } ) } />
		);
		expect(
			container.querySelector( '.mmbb-compact__deal' ).textContent
		).toBe( '10% offnext deal' );
		rerender( <Compact context={ context( { tiers, count: 2 } ) } /> );
		expect(
			container.querySelector( '.mmbb-compact__deal' ).textContent
		).toBe( '10% offnow' );
	} );

	it( 'leaves out the header when there is nothing to show', () => {
		const { container } = render(
			<Compact context={ context( { headline: '' } ) }>
				<p>Body</p>
			</Compact>
		);
		expect( container.querySelector( 'header' ) ).toBeNull();
		expect( container.textContent ).toBe( 'Body' );
	} );
} );
