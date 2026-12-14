// SPDX-License-Identifier: AGPL-3.0-or-later

import {openCardModal} from '@app/features/forge/board/BoardModals';
import {failureText} from '@app/features/forge/board/BoardText';
import {search} from '@app/features/forge/docs/DocCommands';
import {PAGE_LIMITS, snippetParts} from '@app/features/forge/docs/DocHelpers';
import {openDocs, pageHref} from '@app/features/forge/docs/DocNavigation';
import styles from '@app/features/forge/docs/Docs.module.css';
import {DOCS_TEXT, TREE_TEXT} from '@app/features/forge/docs/DocsText';
import type {SearchResult} from '@app/features/forge/docs/DocTypes';
import {type ForgeFailure, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import {Input} from '@app/features/ui/components/form/FormInput';
import {Spinner} from '@app/features/ui/components/Spinner';
import {useLingui} from '@lingui/react/macro';
import {FileTextIcon, MagnifyingGlassIcon, SquaresFourIcon} from '@phosphor-icons/react';
import {useEffect, useState} from 'react';

const SEARCH_DELAY_MS = 250;

function Snippet({text}: {text: string}) {
	return (
		<span className={styles.snippet} data-flx="forge.docs.page-search.snippet.snippet">
			{snippetParts(text).map((part, index) =>
				part.match ? (
					<mark key={index} className={styles.snippetMatch} data-flx="forge.docs.page-search.snippet.snippet-match">
						{part.text}
					</mark>
				) : (
					<span key={index} data-flx="forge.docs.page-search.snippet.span">
						{part.text}
					</span>
				),
			)}
		</span>
	);
}

/** The search box above the tree, and while it holds something, its results instead of the tree. */
export function PageSearch({slug, query, onQuery}: {slug: string; query: string; onQuery: (query: string) => void}) {
	const {i18n} = useLingui();
	const [results, setResults] = useState<Array<SearchResult> | null>(null);
	const [failure, setFailure] = useState<ForgeFailure | null>(null);
	const [searching, setSearching] = useState(false);
	const trimmed = query.trim();
	const active = trimmed.length >= PAGE_LIMITS.searchMinLength;

	useEffect(() => {
		if (!active) {
			setResults(null);
			setFailure(null);
			setSearching(false);
			return;
		}
		let current = true;
		setSearching(true);
		const timer = setTimeout(() => {
			search(trimmed, slug).then(
				(response) => {
					if (!current) return;
					setResults(response.results.filter((result) => result.project.slug === slug));
					setFailure(null);
					setSearching(false);
				},
				(thrown) => {
					if (!current) return;
					setFailure(forgeFailureOf(thrown));
					setSearching(false);
				},
			);
		}, SEARCH_DELAY_MS);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	}, [active, trimmed, slug]);

	return (
		<div className={styles.search} role="search" data-flx="forge.docs.page-search.search">
			<Input
				type="search"
				value={query}
				aria-label={i18n._(TREE_TEXT.searchLabel)}
				placeholder={i18n._(TREE_TEXT.searchPlaceholder)}
				leftIcon={<MagnifyingGlassIcon size={16} data-flx="forge.docs.page-search.magnifying-glass-icon" />}
				onChange={(event) => onQuery(event.target.value)}
				onKeyDown={(event) => {
					if (event.key === 'Escape' && query) {
						event.preventDefault();
						onQuery('');
					}
				}}
				data-flx="forge.docs.page-search.input.query"
			/>
			{active && (
				<div className={styles.results} aria-live="polite" data-flx="forge.docs.page-search.results">
					{searching && !results && (
						<p className={styles.resultsNote} data-flx="forge.docs.page-search.results-note">
							<Spinner size="small" data-flx="forge.docs.page-search.spinner" />
							{i18n._(TREE_TEXT.searching)}
						</p>
					)}
					{failure && (
						<p className={styles.resultsNote} role="alert" data-flx="forge.docs.page-search.results-note--2">
							{failureText(i18n, failure, TREE_TEXT.searchFailed)}
						</p>
					)}
					{results && results.length === 0 && !failure && (
						<p className={styles.resultsNote} data-flx="forge.docs.page-search.results-note--3">
							{i18n._(TREE_TEXT.noResults, {query: trimmed})}
						</p>
					)}
					{results && results.length > 0 && (
						<ul
							className={styles.resultList}
							aria-label={i18n._(TREE_TEXT.resultsLabel)}
							data-flx="forge.docs.page-search.result-list"
						>
							{results.map((result) =>
								result.kind === 'page' ? (
									<li key={`page:${result.id}`} data-flx="forge.docs.page-search.li">
										<a
											href={pageHref(slug, result.id)}
											className={styles.result}
											onClick={(event) => {
												if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
													return;
												event.preventDefault();
												openDocs(slug, result.id);
											}}
											data-flx="forge.docs.page-search.result.open-docs"
										>
											<span className={styles.resultTitle} data-flx="forge.docs.page-search.result-title">
												{result.icon ? (
													<span aria-hidden data-flx="forge.docs.page-search.span">
														{result.icon}
													</span>
												) : (
													<FileTextIcon size={16} aria-hidden data-flx="forge.docs.page-search.file-text-icon" />
												)}
												<bdi data-flx="forge.docs.page-search.bdi">{result.title || i18n._(DOCS_TEXT.untitled)}</bdi>
											</span>
											{result.snippet && <Snippet text={result.snippet} data-flx="forge.docs.page-search.snippet" />}
										</a>
									</li>
								) : (
									<li key={`card:${result.number}`} data-flx="forge.docs.page-search.li--2">
										<button
											type="button"
											className={styles.result}
											onClick={() => openCardModal({slug, number: result.number})}
											data-flx="forge.docs.page-search.result.open-card-modal.button"
										>
											<span className={styles.resultTitle} data-flx="forge.docs.page-search.result-title--2">
												<SquaresFourIcon size={16} aria-hidden data-flx="forge.docs.page-search.squares-four-icon" />
												<span className={styles.resultRef} data-flx="forge.docs.page-search.result-ref">
													{result.ref}
												</span>
												<bdi data-flx="forge.docs.page-search.bdi--2">{result.title}</bdi>
											</span>
											<span className={styles.muted} data-flx="forge.docs.page-search.muted">
												{i18n._(TREE_TEXT.cardResult, {stage: result.stage_name})}
											</span>
											{result.snippet && <Snippet text={result.snippet} data-flx="forge.docs.page-search.snippet--2" />}
										</button>
									</li>
								),
							)}
						</ul>
					)}
				</div>
			)}
		</div>
	);
}
