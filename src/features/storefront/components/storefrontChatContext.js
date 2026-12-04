import { createContext, useContext } from 'react'

/**
 * Lets the product detail page tell the storefront chat widget which product the shopper is looking at
 * (`{ id, name }`, or null). Only the id is ever sent to the backend; the name is for the widget's chip.
 */
export const StorefrontChatContext = createContext({ product: null, setProduct: () => {} })

export const useStorefrontChat = () => useContext(StorefrontChatContext)
