import apiFetch from '@wordpress/api-fetch';
import {
	getAttributes,
	getAttributeTerms,
	previewQuiz,
} from '../../../src/admin/api';

jest.mock( '@wordpress/api-fetch', () => jest.fn() );

beforeEach( () => {
	apiFetch.mockReset();
	apiFetch.mockResolvedValue( {} );
} );

describe( 'quiz requests', () => {
	it( 'tests a draft quiz with the answers, without saving it', async () => {
		const config = { type: 'quiz', quiz: { size: 3 } };
		await previewQuiz( config, [ 'a1', 'a3' ] );
		expect( apiFetch ).toHaveBeenCalledWith( {
			path: '/mmbb/v1/campaigns/quiz-preview',
			method: 'POST',
			data: { config, answers: [ 'a1', 'a3' ] },
		} );
	} );

	it( 'reads attributes and their terms from WooCommerce', async () => {
		await getAttributes();
		expect( apiFetch.mock.calls[ 0 ][ 0 ].path ).toBe(
			'/wc/v3/products/attributes?per_page=100'
		);
		await getAttributeTerms( 3 );
		expect( apiFetch.mock.calls[ 1 ][ 0 ].path ).toBe(
			'/wc/v3/products/attributes/3/terms?per_page=100'
		);
	} );
} );
