import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as api from '../../../src/admin/api';
import ProductIdPicker from '../../../src/admin/editor/ProductIdPicker';

jest.mock( '../../../src/admin/api', () => ( { getProducts: jest.fn() } ) );

const store = Array.from( { length: 22 }, ( _, i ) => ( {
	id: i + 1,
	name: `Product ${ i + 1 }`,
	type: 'simple',
	price: 5,
} ) );

const boxes = () => screen.queryAllByRole( 'checkbox' );
const more = () => screen.queryByRole( 'button', { name: 'Show more' } );

beforeEach( () => {
	api.getProducts.mockReset();
	api.getProducts.mockImplementation( ( { search = '', page = 1 } ) =>
		Promise.resolve(
			store
				.filter( ( p ) => p.name.includes( search ) )
				.slice( ( page - 1 ) * 20, page * 20 )
		)
	);
} );

describe( 'ProductIdPicker', () => {
	it( 'lists four products, then four more at a time to the last one', async () => {
		render(
			<ProductIdPicker label="Pages" ids={ [] } onChange={ () => {} } />
		);
		await waitFor( () => expect( boxes() ).toHaveLength( 4 ) );

		fireEvent.click( more() );
		expect( boxes() ).toHaveLength( 8 );
		expect( api.getProducts ).toHaveBeenCalledTimes( 1 );

		for ( const count of [ 12, 16, 20, 22 ] ) {
			fireEvent.click( more() );
			await waitFor( () => expect( boxes() ).toHaveLength( count ) );
		}
		await waitFor( () => expect( more() ).toBeNull() );
	} );

	it( 'goes back to four products on a new search', async () => {
		render(
			<ProductIdPicker label="Pages" ids={ [] } onChange={ () => {} } />
		);
		await waitFor( () => expect( boxes() ).toHaveLength( 4 ) );
		fireEvent.click( more() );
		expect( boxes() ).toHaveLength( 8 );

		fireEvent.change( screen.getByRole( 'searchbox' ), {
			target: { value: 'Product 1' },
		} );
		await waitFor( () =>
			expect(
				screen.queryByRole( 'checkbox', { name: 'Add Product 10' } )
			).not.toBeNull()
		);
		expect( boxes() ).toHaveLength( 4 );
	} );
} );
