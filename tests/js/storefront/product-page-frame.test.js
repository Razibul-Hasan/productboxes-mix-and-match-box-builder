import { render, screen } from '@testing-library/react';
import ProductPageFrame, {
	frameProduct,
} from '../../../src/storefront/ProductPageFrame';

const row = ( id, name ) => ( {
	id: String( id ),
	product_id: id,
	variation_id: 0,
	name,
	meta: 'Coffee & tea',
	price: 1600,
	compare_at: 0,
	image: null,
} );

const payload = ( fbt = {} ) => ( {
	money: { currency: 'USD', decimals: 2 },
	config: { type: 'fbt', fbt: { anchor: 7, position: 'after', ...fbt } },
	products: [ row( 3, 'Mug' ), row( 7, 'Espresso Roast' ) ],
} );

const order = ( container ) =>
	Array.from(
		container.querySelectorAll( '.mmbb-pdp__form, .block' ),
		( el ) => ( el.classList.contains( 'block' ) ? 'block' : 'form' )
	);

describe( 'Product page frame', () => {
	it( 'shows the anchor product, else the first row', () => {
		expect( frameProduct( payload() ).name ).toBe( 'Espresso Roast' );
		expect( frameProduct( payload( { anchor: 0 } ) ).name ).toBe( 'Mug' );
		expect( frameProduct( { config: {}, products: [] } ) ).toBeNull();
	} );

	it( 'puts the add-ons below the add to cart form by default', () => {
		const { container } = render(
			<ProductPageFrame payload={ payload() }>
				<div className="block" />
			</ProductPageFrame>
		);
		expect(
			screen.getByText( 'Espresso Roast', {
				selector: '.mmbb-pdp__name',
			} )
		).toBeTruthy();
		expect( order( container ) ).toEqual( [ 'form', 'block' ] );
	} );

	it( 'puts the add-ons above the form when the box asks for it', () => {
		const { container } = render(
			<ProductPageFrame payload={ payload( { position: 'before' } ) }>
				<div className="block" />
			</ProductPageFrame>
		);
		expect( order( container ) ).toEqual( [ 'block', 'form' ] );
	} );

	it( 'shows the block alone when there is no product', () => {
		const { container } = render(
			<ProductPageFrame payload={ { config: {}, products: [] } }>
				<div className="block" />
			</ProductPageFrame>
		);
		expect( container.querySelector( '.mmbb-pdp' ) ).toBeNull();
		expect( container.querySelector( '.block' ) ).not.toBeNull();
	} );
} );
