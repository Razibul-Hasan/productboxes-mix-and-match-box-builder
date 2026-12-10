/**
 * Shared semantic frame for templates that use the engine's standard structure.
 *
 * @param {Object} props           Frame props.
 * @param {string} props.slug      Template slug.
 * @param {string} props.className Extra class, such as is-inline.
 * @param {Object} props.children  Shared builder UI.
 */
export default function TemplateFrame( { slug, className = '', children } ) {
	return (
		<div
			className={ `mmbb-template mmbb-template--${ slug }${
				className ? ' ' + className : ''
			}` }
		>
			{ children }
		</div>
	);
}
