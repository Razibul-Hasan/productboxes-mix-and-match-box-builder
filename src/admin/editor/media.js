import apiFetch from '@wordpress/api-fetch';
import { useEffect, useState } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';

/**
 * Open the WordPress media library and resolve with the chosen image id,
 * or null when the dialog is closed without a choice.
 *
 * @param {string} title  Dialog title.
 * @param {string} button Select button label.
 * @return {Promise<number|null>} Attachment id.
 */
export function pickImage( title, button ) {
	return new Promise( ( resolve ) => {
		const frame = window.wp?.media?.( {
			title,
			button: { text: button },
			library: { type: 'image' },
			multiple: false,
		} );
		if ( ! frame ) {
			resolve( null );
			return;
		}
		frame.on( 'select', () => {
			const attachment = frame
				.state()
				.get( 'selection' )
				.first()
				?.toJSON();
			resolve( attachment ? attachment.id : null );
		} );
		// The media toolbar closes the frame *before* firing "select", so
		// resolve on close only after "select" has had a chance to run.
		frame.on( 'close', () => setTimeout( () => resolve( null ), 0 ) );
		frame.open();
	} );
}

/**
 * The address of a library image's medium size, or '' while there is none.
 *
 * @param {number} id Attachment id; 0 for none.
 * @return {string} Image address.
 */
export function useMediaUrl( id ) {
	const [ url, setUrl ] = useState( '' );

	useEffect( () => {
		let live = true;
		if ( ! id ) {
			setUrl( '' );
			return undefined;
		}
		apiFetch( {
			path: addQueryArgs( '/wp/v2/media/' + id, {
				_fields: 'id,source_url,media_details.sizes',
			} ),
		} )
			.then( ( media ) => {
				if ( live ) {
					setUrl(
						media?.media_details?.sizes?.medium?.source_url ||
							media?.source_url ||
							''
					);
				}
			} )
			.catch( () => live && setUrl( '' ) );
		return () => {
			live = false;
		};
	}, [ id ] );

	return url;
}
