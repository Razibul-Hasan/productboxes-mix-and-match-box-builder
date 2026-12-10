import { __, sprintf } from '@wordpress/i18n';

/**
 * The words on a box row's main button. A draft isn't finished, so the button
 * says what comes next; a box that is out says Edit.
 *
 * @param {Object} campaign Box from the REST API.
 * @return {string} Button text.
 */
export function editText( campaign ) {
	return campaign.status === 'draft'
		? __( 'Continue setup', 'productboxes-mix-and-match-box-builder' )
		: __( 'Edit', 'productboxes-mix-and-match-box-builder' );
}

/**
 * The same button's name for screen readers, with the box name.
 *
 * @param {Object} campaign Box from the REST API.
 * @return {string} Accessible label.
 */
export function editLabel( campaign ) {
	return campaign.status === 'draft'
		? sprintf(
				/* translators: %s: Box name. */
				__(
					'Continue setting up %s',
					'productboxes-mix-and-match-box-builder'
				),
				campaign.title
		  )
		: sprintf(
				/* translators: %s: Box name. */
				__( 'Edit %s', 'productboxes-mix-and-match-box-builder' ),
				campaign.title
		  );
}
