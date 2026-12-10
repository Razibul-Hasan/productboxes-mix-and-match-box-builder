import { __ } from '@wordpress/i18n';

/**
 * The words of the editor's step flow for one box type: the step names in the
 * top bar, the sidebar title and intro, and the last stop (publish).
 *
 * Step ids stay products, discounts and design for every type; only the words change.
 *
 * @param {string} type Stored `config.type`. An unknown type reads as tiered.
 * @return {{steps: Object, publish: {nav: string}}} Copy by step id.
 */
export function flowFor( type ) {
	const design = {
		nav: __( 'Look', 'productboxes-mix-and-match-box-builder' ),
		title: __(
			'Make it look right',
			'productboxes-mix-and-match-box-builder'
		),
		intro: __(
			'Pick a template and colours. The preview updates as you go.',
			'productboxes-mix-and-match-box-builder'
		),
	};
	// Every type ends at Publish; a Frequently bought together block picks its product pages there.
	const publish = {
		nav: __( 'Publish', 'productboxes-mix-and-match-box-builder' ),
	};

	let products;
	let discounts;

	switch ( type ) {
		case 'fixed':
			products = {
				nav: __( 'Products', 'productboxes-mix-and-match-box-builder' ),
				title: __(
					'Pick the products',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Choose what shoppers can fill each box with.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			discounts = {
				nav: __(
					'Box sizes',
					'productboxes-mix-and-match-box-builder'
				),
				title: __(
					'Set the box sizes',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Add the sizes shoppers choose from and what each one costs or saves.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			break;
		case 'bundle':
			products = {
				nav: __( 'Products', 'productboxes-mix-and-match-box-builder' ),
				title: __(
					'Pick the products',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Choose what shoppers can put in the bundle.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			discounts = {
				nav: __(
					'Bundle price',
					'productboxes-mix-and-match-box-builder'
				),
				title: __(
					'Set the bundle price',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Choose how many items are in the bundle and what it costs.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			break;
		case 'curated':
			products = {
				nav: __( 'The set', 'productboxes-mix-and-match-box-builder' ),
				title: __(
					'Build the set',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Add the products in the set. Mark the ones shoppers must keep.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			discounts = {
				nav: __(
					'Set discount',
					'productboxes-mix-and-match-box-builder'
				),
				title: __(
					'Reward the full set',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Shoppers save when they take the whole set.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			break;
		case 'fbt':
			products = {
				nav: __(
					'Suggestions',
					'productboxes-mix-and-match-box-builder'
				),
				title: __(
					'Choose suggestions',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Pick what to offer next to the product, or let the plugin choose.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			discounts = {
				nav: __( 'Discount', 'productboxes-mix-and-match-box-builder' ),
				title: __(
					'Set the discount',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Each extra item raises the discount. The product on the page counts too.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			break;
		case 'quiz':
			products = {
				nav: __(
					'Questions',
					'productboxes-mix-and-match-box-builder'
				),
				title: __(
					'Write your questions',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Two to four questions work best. Each answer points to products.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			discounts = {
				nav: __( 'Result', 'productboxes-mix-and-match-box-builder' ),
				title: __(
					'Shape the result',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Choose how many products to show and what the full set saves.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			break;
		default:
			products = {
				nav: __( 'Products', 'productboxes-mix-and-match-box-builder' ),
				title: __(
					'Pick the products',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Choose what shoppers can put in the box. Drag to change the order.',
					'productboxes-mix-and-match-box-builder'
				),
			};
			discounts = {
				nav: __( 'Discount', 'productboxes-mix-and-match-box-builder' ),
				title: __(
					'Set the discount',
					'productboxes-mix-and-match-box-builder'
				),
				intro: __(
					'Bigger boxes save more. Choose how many items unlock each discount.',
					'productboxes-mix-and-match-box-builder'
				),
			};
	}

	return { steps: { products, discounts, design }, publish };
}
