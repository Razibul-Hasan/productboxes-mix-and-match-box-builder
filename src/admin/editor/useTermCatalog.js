import { useEffect, useMemo, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { getAttributes, getAttributeTerms, getTerms } from '../api';

// How many attributes are read, and how many terms of each taxonomy.
const MAX_ATTRIBUTES = 20;

/**
 * The terms a quiz answer can match: product categories, tags and the terms of every
 * product attribute, in groups. Loaded once. A list that fails to load is left out, so the
 * picker still works with the others.
 *
 * @return {{groups: Object[], byId: Object, loading: boolean}} Groups of
 *         { key, label, terms: [{ id, name }] }, and the terms by id.
 */
export default function useTermCatalog() {
	const [ groups, setGroups ] = useState( [] );
	const [ loading, setLoading ] = useState( true );

	useEffect( () => {
		let live = true;
		const safe = ( request ) => request.catch( () => [] );
		const lists = ( taxonomy, key, label ) =>
			safe( getTerms( { taxonomy, per_page: 100 } ) ).then(
				( terms ) => ( {
					key,
					label,
					terms: ( terms || [] ).map( ( term ) => ( {
						id: term.id,
						name: term.name,
					} ) ),
				} )
			);
		const attributes = safe( getAttributes() ).then( ( list ) =>
			Promise.all(
				( list || [] ).slice( 0, MAX_ATTRIBUTES ).map( ( attribute ) =>
					safe( getAttributeTerms( attribute.id ) ).then(
						( terms ) => ( {
							key: 'attribute-' + attribute.id,
							label: attribute.name,
							terms: ( terms || [] ).map( ( term ) => ( {
								id: term.id,
								name: term.name,
							} ) ),
						} )
					)
				)
			)
		);
		Promise.all( [
			lists(
				'product_cat',
				'category',
				__( 'Category', 'productboxes-mix-and-match-box-builder' )
			),
			lists(
				'product_tag',
				'tag',
				__( 'Tag', 'productboxes-mix-and-match-box-builder' )
			),
			attributes,
		] ).then( ( [ categories, tags, attributeGroups ] ) => {
			if ( live ) {
				setGroups(
					[ categories, tags, ...attributeGroups ].filter(
						( group ) => group.terms.length > 0
					)
				);
				setLoading( false );
			}
		} );
		return () => {
			live = false;
		};
	}, [] );

	const byId = useMemo( () => {
		const out = {};
		groups.forEach( ( group ) =>
			group.terms.forEach( ( term ) => {
				out[ term.id ] = { ...term, group: group.label };
			} )
		);
		return out;
	}, [ groups ] );

	return { groups, byId, loading };
}
