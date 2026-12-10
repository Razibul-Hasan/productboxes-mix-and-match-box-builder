/**
 * One answer of a quiz question: a picture (or the label's first letter) over the label.
 * It is a button, so Enter and Space pick it, and `aria-pressed` shows the earlier
 * choice when the shopper comes back to the question.
 *
 * @param {Object}      props
 * @param {string}      props.label    Answer text.
 * @param {Object|null} props.image    { src, srcset, sizes, alt } or null.
 * @param {boolean}     props.selected The answer chosen before.
 * @param {Function}    props.onSelect Called when the card is picked.
 * @param {boolean}     props.plain    No answer of the question has a picture: show the label alone.
 */
export default function AnswerCard( {
	label,
	image,
	selected,
	onSelect,
	plain = false,
} ) {
	const letter = Array.from( String( label ).trim() )[ 0 ] || '';
	return (
		<button
			type="button"
			className={ `mmbb-quiz__card${ selected ? ' is-selected' : '' }${
				plain ? ' is-plain' : ''
			}` }
			aria-pressed={ selected }
			onClick={ onSelect }
		>
			{ plain ? null : (
				<span className="mmbb-quiz__art">
					{ image && image.src ? (
						<img
							src={ image.src }
							srcSet={ image.srcset || undefined }
							sizes={ image.sizes || undefined }
							alt=""
							loading="lazy"
						/>
					) : (
						<span className="mmbb-quiz__letter" aria-hidden="true">
							{ letter.toUpperCase() }
						</span>
					) }
				</span>
			) }
			<span className="mmbb-quiz__answer">{ label }</span>
		</button>
	);
}
