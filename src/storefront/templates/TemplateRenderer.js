import Bold from './Bold';
import Clean from './Clean';
import Compact from './Compact';
import Editorial from './Editorial';
import Gift from './Gift';
import Night from './Night';
import Pastel from './Pastel';
import Split from './Split';
import Spotlight from './Spotlight';
import Steps from './Steps';
import TemplateFrame from './TemplateFrame';

// Templates whose own header takes a column beside the box.
const HEADER_LAYOUTS = [ 'editorial', 'split' ];

const TEMPLATES = {
	spotlight: Spotlight,
	clean: Clean,
	steps: Steps,
	gift: Gift,
	bold: Bold,
	pastel: Pastel,
	editorial: Editorial,
	night: Night,
	split: Split,
	compact: Compact,
};

/**
 * Select a storefront template without changing the shared box state contract.
 *
 * @param {Object}  props          Renderer props shared by all templates.
 * @param {string}  props.template Requested template slug.
 * @param {Object}  props.context  Live presentation values for template chrome.
 * @param {boolean} props.inline   Drawn inside another layout (add-ons on a product page):
 *                                 a template keeps its look but drops its header column.
 */
export default function TemplateRenderer( {
	template,
	context,
	inline = false,
	...props
} ) {
	if ( inline && HEADER_LAYOUTS.includes( template ) ) {
		return (
			<TemplateFrame
				slug={ template }
				className="is-inline"
				{ ...props }
			/>
		);
	}
	const Component = TEMPLATES[ template ] || Spotlight;
	return <Component context={ context } { ...props } />;
}
