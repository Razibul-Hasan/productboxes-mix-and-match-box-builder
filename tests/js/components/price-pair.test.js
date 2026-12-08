import { render, screen } from '@testing-library/react';
import { MoneyProvider, PricePair } from '../../../src/components';

const money = { symbol: '$', position: 'left', decimals: 2 };

describe( 'PricePair', () => {
	it( 'strikes the old price and reads Was and Now to screen readers', () => {
		const { container } = render(
			<MoneyProvider settings={ money }>
				<PricePair total={ 4050 } compareAt={ 4500 } size="lg" />
			</MoneyProvider>
		);
		const old = container.querySelector( 's' );
		expect( old.textContent ).toBe( 'Was $45.00' );
		expect( container.querySelector( 'b' ).textContent ).toBe(
			'Now $40.50'
		);
		expect( container.firstChild.className ).toContain( 'mmbb-price--lg' );
	} );

	it.each( [ [ null ], [ 0 ], [ 4050 ], [ 3000 ] ] )(
		'shows only the price when compareAt is %s',
		( compareAt ) => {
			const { container } = render(
				<MoneyProvider settings={ money }>
					<PricePair total={ 4050 } compareAt={ compareAt } />
				</MoneyProvider>
			);
			expect( container.querySelector( 's' ) ).toBeNull();
			expect( screen.getByText( '$40.50' ) ).toBeTruthy();
			expect( screen.queryByText( 'Now' ) ).toBeNull();
		}
	);
} );
