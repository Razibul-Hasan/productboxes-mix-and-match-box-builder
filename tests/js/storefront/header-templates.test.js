import { render, screen } from '@testing-library/react';
import Night from '../../../src/storefront/templates/Night';
import Editorial from '../../../src/storefront/templates/Editorial';
import TemplateRenderer from '../../../src/storefront/templates/TemplateRenderer';

const context = ( extra = {} ) => ( {
	headline: 'Any 3 for 55',
	intro: '',
	count: 0,
	capacity: 3,
	tiers: [],
	...extra,
} );
const tiers = [
	{ qty: 2, label: '10% off' },
	{ qty: 4, label: '20% off' },
];

describe( 'Night template', () => {
	it( 'counts a box without tiers by what is left, and says when it is full', () => {
		const { rerender } = render(
			<Night context={ context() }>
				<p>Body</p>
			</Night>
		);
		expect( screen.getByText( 'Start filling' ) ).toBeTruthy();
		rerender(
			<Night context={ context( { count: 1 } ) }>
				<p>Body</p>
			</Night>
		);
		expect( screen.getByText( '2 to go' ) ).toBeTruthy();
		rerender(
			<Night context={ context( { count: 3 } ) }>
				<p>Body</p>
			</Night>
		);
		expect( screen.getByText( 'All set' ) ).toBeTruthy();
	} );

	it( 'promises more savings only for a tiered box', () => {
		const { rerender } = render(
			<Night context={ context() }>
				<p>Body</p>
			</Night>
		);
		expect( screen.queryByText( 'Build more · save more' ) ).toBeNull();
		rerender(
			<Night context={ context( { tiers, count: 2, capacity: 6 } ) }>
				<p>Body</p>
			</Night>
		);
		expect( screen.getByText( 'Build more · save more' ) ).toBeTruthy();
		expect( screen.getByText( '10% off' ) ).toBeTruthy();
	} );

	it( 'leaves the count ring out when there is no box to fill', () => {
		render(
			<Night context={ context( { capacity: 0 } ) }>
				<p>Body</p>
			</Night>
		);
		expect( screen.queryByRole( 'img' ) ).toBeNull();
		expect( screen.getByText( 'Any 3 for 55' ) ).toBeTruthy();
	} );
} );

describe( 'Editorial template', () => {
	it( 'shows "Up to" and the tier list only when the box has them', () => {
		const { rerender } = render(
			<Editorial context={ context( { capacity: 0 } ) }>
				<p>Body</p>
			</Editorial>
		);
		expect( screen.queryByText( /Up to/ ) ).toBeNull();
		expect( screen.queryByRole( 'list' ) ).toBeNull();
		rerender(
			<Editorial context={ context( { capacity: 6, tiers } ) }>
				<p>Body</p>
			</Editorial>
		);
		expect( screen.getByText( 'Up to 6' ) ).toBeTruthy();
		expect( screen.getByRole( 'list' ) ).toBeTruthy();
	} );
} );

describe( 'templates drawn inside a product page', () => {
	it.each( [ 'editorial', 'split' ] )(
		'keeps the %s look but drops its header column',
		( template ) => {
			const { container } = render(
				<TemplateRenderer
					template={ template }
					context={ context() }
					inline
				>
					<p>Body</p>
				</TemplateRenderer>
			);
			const frame = container.firstChild;
			expect( frame.className ).toBe(
				`mmbb-template mmbb-template--${ template } is-inline`
			);
			expect( screen.queryByText( 'Any 3 for 55' ) ).toBeNull();
			expect( screen.getByText( 'Body' ) ).toBeTruthy();
		}
	);

	it( 'keeps the header column on a page of its own', () => {
		render(
			<TemplateRenderer template="editorial" context={ context() }>
				<p>Body</p>
			</TemplateRenderer>
		);
		expect( screen.getByText( 'Any 3 for 55' ) ).toBeTruthy();
	} );
} );
