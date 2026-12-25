import { BrowserRouter, Routes, Route, Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Search, ShoppingBag, User, Menu, ChevronRight, Minus, Plus, Trash2, Clock3, ShieldCheck, CakeSlice } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type ProductVariant = { id: string; name: string; size: string | null; price: number; is_active: boolean }
type ProductAddon = { id: string; name: string; price: number; is_active: boolean }
type Product = {
  id: string
  name: string
  description: string
  base_price: number | null
  sale_price: number | null
  preparation_hours: number
  category_id: string
  tags: string[] | null
  is_active: boolean
  product_images?: { image_url: string; is_primary: boolean }[]
  categories?: { name: string }
  product_variants?: ProductVariant[]
  product_addons?: { addons: ProductAddon | null }[]
}

type CartItem = { product: Product; quantity: number; variant?: ProductVariant; addons: ProductAddon[] }

const inr = (value: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value)
const productPriceLabel = (salePrice: number | null, basePrice: number | null) => {
  const price = salePrice ?? basePrice
  return price == null ? 'Price not set' : inr(price)
}

function Logo() {
  return <Link to="/" className="flex items-center gap-2 no-underline text-[#4a2c22]" aria-label="Preeti's Bakery home">
    <span className="grid h-10 w-10 place-items-center rounded-full bg-[#ef8e9c] text-white shadow-sm ring-2 ring-[#f6ddd9]" aria-hidden="true"><CakeSlice size={22} strokeWidth={2.25}/></span>
    <span><strong className="block text-lg leading-5">Preeti's</strong><small className="block text-[10px] font-bold tracking-[0.28em] text-[#c56a78]">BAKERY</small></span>
  </Link>
}

function Header({ cartCount }: { cartCount: number }) {
  const [menu, setMenu] = useState(false)
  const [search, setSearch] = useState('')
  const navigate = useNavigate()
  return <>
    <header className="sticky top-0 z-40 border-b border-[#ead8d0] bg-[#fffaf5]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 lg:px-6">
        <button className="rounded-lg p-2 lg:hidden" onClick={() => setMenu(!menu)} aria-label="Toggle menu"><Menu size={22}/></button>
        <Logo/>
        <form className="mx-auto hidden max-w-xl flex-1 md:flex" onSubmit={(e) => { e.preventDefault(); navigate(`/?search=${encodeURIComponent(search)}`) }}>
          <label className="flex w-full items-center rounded-full border border-[#e5d2c8] bg-white px-4 shadow-sm">
            <Search size={18} className="text-[#a98b7f]"/>
            <input value={search} onChange={e => setSearch(e.target.value)} className="w-full border-0 bg-transparent px-3 py-2.5 outline-none" placeholder="Search cakes, cupcakes & chocolates"/>
          </label>
        </form>
        <Link to="/account" className="flex flex-col items-center text-xs text-[#4a2c22] no-underline"><User size={21}/><span className="hidden sm:block">Account</span></Link>
        <Link to="/cart" className="relative flex flex-col items-center text-xs text-[#4a2c22] no-underline"><ShoppingBag size={22}/><span className="hidden sm:block">Cart</span>{cartCount > 0 && <b className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-[#d96f7e] px-1 text-[10px] text-white">{cartCount}</b>}</Link>
      </div>
      {menu && <nav className="border-t border-[#ead8d0] px-4 py-3 lg:hidden"><div className="flex flex-wrap gap-5 text-sm font-semibold"><Link to="/products/cakes">Cakes</Link><Link to="/products/cupcakes">Cupcakes</Link><Link to="/products/chocolates">Chocolates</Link></div></nav>}
      <div className="border-t border-[#f1e5df] px-4 py-2 md:hidden">
        <form onSubmit={(e) => { e.preventDefault(); navigate(`/?search=${encodeURIComponent(search)}`) }} className="flex items-center rounded-full border border-[#e5d2c8] bg-white px-3">
          <Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} className="w-full border-0 bg-transparent px-2 py-2 outline-none" placeholder="Search bakery"/>
        </form>
      </div>
    </header>
  </>
}

function Footer() {
  return <footer className="mt-16 border-t border-[#ead8d0] bg-[#4a2c22] text-[#fff7f0]">
    <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 md:grid-cols-3">
      <div><Logo/><p className="mt-4 max-w-xs text-sm opacity-75">Freshly baked happiness for every celebration.</p></div>
      <div><h3 className="font-bold">Shop</h3><div className="mt-3 flex flex-col gap-2 text-sm opacity-80"><Link to="/products/cakes">Cakes</Link><Link to="/products/cupcakes">Cupcakes</Link><Link to="/products/chocolates">Chocolates</Link></div></div>
      <div><h3 className="font-bold">Help</h3><div className="mt-3 flex flex-col gap-2 text-sm opacity-80"><Link to="/account">Track order</Link><Link to="/admin">Admin</Link></div></div>
    </div>
  </footer>
}

function ProductCard({ product, onAdd }: { product: Product; onAdd: (p: Product, variant?: ProductVariant, addons?: ProductAddon[]) => void }) {
  const variants = (product.product_variants || []).filter(variant => variant.is_active)
  const addons = (product.product_addons || []).flatMap(link => link.addons?.is_active ? [link.addons] : [])
  const [selectedVariantId, setSelectedVariantId] = useState('')
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([])
  const selectedVariant = variants.find(variant => variant.id === selectedVariantId)
  const selectedAddonPrice = addons.reduce((sum, addon) => sum + (selectedAddonIds.includes(addon.id) ? addon.price : 0), 0)
  const basePrice = product.sale_price ?? product.base_price
  const price = selectedVariant?.price ?? (variants.length ? null : basePrice)
  const displayPrice = variants.length
    ? `From ${inr(Math.min(...variants.map(variant => variant.price)))}`
    : productPriceLabel(product.sale_price, product.base_price)
  const selectedPriceLabel = price == null
    ? `${displayPrice}${selectedAddonPrice ? ` + ${inr(selectedAddonPrice)} extras` : ''}`
    : inr(price + selectedAddonPrice)
  const image = product.product_images?.find(i => i.is_primary)?.image_url || product.product_images?.[0]?.image_url
  return <article className="group min-w-0 overflow-hidden rounded-2xl border border-[#ead8d0] bg-white">
    <div className="relative aspect-[3/2] bg-[#f7eee7] sm:aspect-[4/3]">
      {image ? <img src={image} alt={product.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105"/> : <div className="grid h-full place-items-center text-5xl text-[#d7a99a]">♡</div>}
      {product.tags?.includes('bestseller') && <span className="absolute left-3 top-3 rounded-full bg-[#d96f7e] px-2.5 py-1 text-[10px] font-bold uppercase text-white">Bestseller</span>}
    </div>
    <div className="p-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-[#b68a7c]">{product.categories?.name || 'Fresh bakery'}</p>
      <h3 className="mt-1 line-clamp-1 font-bold text-[#4a2c22]">{product.name}</h3>
      <p className="mt-1 flex items-center gap-1 text-xs text-[#9b7d72]"><Clock3 size={13}/>{product.preparation_hours}h preparation</p>
      {variants.length > 0 && <label className="mt-3 block text-xs font-semibold">Size
        <select value={selectedVariantId} onChange={event => setSelectedVariantId(event.currentTarget.value)} className="mt-1 w-full rounded-lg border border-[#dfcbbf] px-2 py-2">
          <option value="">Choose a size</option>
          {variants.map(variant => <option key={variant.id} value={variant.id}>{variant.size || variant.name} · {inr(variant.price)}</option>)}
        </select>
      </label>}
      {addons.length > 0 && <fieldset className="mt-3 space-y-1">
        <legend className="text-xs font-semibold">Optional extras</legend>
        {addons.map(addon => <label key={addon.id} className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={selectedAddonIds.includes(addon.id)} onChange={event => { const checked = event.currentTarget.checked; setSelectedAddonIds(ids => checked ? [...ids, addon.id] : ids.filter(id => id !== addon.id)) }}/>
          <span>{addon.name} · {inr(addon.price)}</span>
        </label>)}
      </fieldset>}
      <div className="mt-3 flex items-center justify-between">
        <div><strong>{selectedPriceLabel}</strong>{!variants.length && !selectedAddonPrice && product.sale_price && product.base_price != null && <small className="ml-1 text-[#a98b7f] line-through">{inr(product.base_price)}</small>}</div>
        <button disabled={price == null} onClick={() => onAdd(product, selectedVariant, addons.filter(addon => selectedAddonIds.includes(addon.id)))} className="rounded-full bg-[#4a2c22] px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50" aria-label={`Add ${product.name} to cart`}>ADD</button>
      </div>
    </div>
  </article>
}

function SetupNotice() {
  return <div className="mx-4 mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 md:mx-auto md:max-w-7xl">
    <strong>Setup required:</strong> Add <code>.env.local</code> with your Supabase URL and anon key, then apply the SQL migration. The public site and database features stay disabled until configuration is complete.
  </div>
}

function Home({ onAdd }: { onAdd: (p: Product, variant?: ProductVariant, addons?: ProductAddon[]) => void }) {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [loadError, setLoadError] = useState('')
  const { category } = useParams()
  const [searchParams] = useSearchParams()
  const search = (searchParams.get('search') || '').trim().toLowerCase()
  useEffect(() => {
    if (!supabase) return
    supabase.from('products').select('*, categories(name), product_images(image_url,is_primary), product_variants(id,name,size,price,is_active), product_addons(addons(id,name,price,is_active))').eq('is_active', true).then(({ data, error }) => {
      if (error) setLoadError(`Could not load products: ${error.message}`)
      else setProducts((data as Product[]) || [])
      setLoading(false)
    })
  }, [])
  const visibleProducts = products.filter(product => {
    const matchesCategory = !category || product.categories?.name?.toLowerCase().replaceAll(' ', '-') === category
      || product.categories?.name?.toLowerCase() === category
    const matchesSearch = !search || `${product.name} ${product.description || ''}`.toLowerCase().includes(search)
    return matchesCategory && matchesSearch
  })
  const categories = [
    ['Cakes', 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=600&q=80'],
    ['Cupcakes', 'https://images.unsplash.com/photo-1576618148400-f54bed99fcfd?auto=format&fit=crop&w=600&q=80'],
    ['Chocolates', 'https://images.unsplash.com/photo-1549007994-cb92caebd54b?auto=format&fit=crop&w=600&q=80'],
  ]
  const categoryTitle = category
    ? categories.find(([name]) => name.toLowerCase() === category)?.[0] || 'Products'
    : ''
  useEffect(() => {
    if (category) window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [category])

  if (category) return <>
    {!isSupabaseConfigured && <SetupNotice/>}
    <main className="mx-auto min-h-[65vh] max-w-7xl px-4 py-8 lg:px-6">
      <Link to="/" className="text-sm font-bold text-[#b45f6c] no-underline">← Back to shop</Link>
      <div className="mb-6 mt-4 flex items-end justify-between">
        <div><p className="text-sm font-bold text-[#d96f7e]">Fresh from the oven</p><h1 className="text-3xl font-black">{categoryTitle}</h1></div>
        <span className="text-sm text-[#9b7d72]">{visibleProducts.length} product{visibleProducts.length === 1 ? '' : 's'}</span>
      </div>
      {loading ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[1,2,3,4].map(i => <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-[#eee3dc]"/>)}</div> :
        loadError ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{loadError}</div> :
        visibleProducts.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 sm:gap-5">{visibleProducts.map(product => <ProductCard key={product.id} product={product} onAdd={onAdd}/>)}</div> :
        <div className="rounded-2xl border border-dashed border-[#d9bfb1] p-10 text-center text-[#9b7d72]">No products in this category yet.</div>}
    </main>
  </>
  return <>
    {!isSupabaseConfigured && <SetupNotice/>}
    <main>
      <section className="mx-auto max-w-7xl px-4 pt-5 lg:px-6">
        <div className="relative min-h-[330px] overflow-hidden rounded-[28px] bg-[#f6ddd9]">
          <img src="https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=1600&q=85" alt="Fresh celebration cake" className="absolute inset-0 h-full w-full object-cover"/>
          <div className="absolute inset-0 bg-gradient-to-r from-[#4a2c22]/85 via-[#4a2c22]/40 to-transparent"/>
          <div className="relative flex min-h-[330px] max-w-xl flex-col justify-center px-7 py-10 text-white sm:px-12">
            <span className="mb-3 w-fit rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-widest">Fresh & hand-finished</span>
            <h1 className="text-4xl font-black leading-tight sm:text-5xl">Make every moment sweeter</h1>
            <p className="mt-4 text-lg text-white/85">Fresh cakes, dreamy cupcakes and gifts made for celebrations.</p>
            <Link to="/products/cakes" className="mt-6 w-fit rounded-full bg-[#ef8e9c] px-6 py-3 font-bold no-underline text-white shadow-lg">Explore cakes <ChevronRight className="inline" size={18}/></Link>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-10 lg:px-6">
        <div className="mb-5 flex items-end justify-between"><div><p className="text-sm font-bold text-[#d96f7e]">Explore</p><h2 className="text-2xl font-black sm:text-3xl">Shop by category</h2></div></div>
        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          {categories.map(([name, image]) => <Link key={name} to={`/products/${name.toLowerCase()}`} className="group overflow-hidden rounded-2xl bg-[#f4e7df] no-underline">
            <img src={image} alt={name} className="aspect-square w-full object-cover transition duration-500 group-hover:scale-105"/>
            <div className="p-3 text-center font-bold text-[#4a2c22]">{name}<span className="mt-1 block text-xs font-medium text-[#b45f6c]">Shop now →</span></div>
          </Link>)}
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 lg:px-6">
        <div className="mb-5 flex items-end justify-between"><div><p className="text-sm font-bold text-[#d96f7e]">Fresh from the oven</p><h2 className="text-2xl font-black sm:text-3xl">Featured products</h2></div></div>
        {loading ? <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[1,2,3,4].map(i => <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl bg-[#eee3dc]"/>)}</div> :
          loadError ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{loadError} Make sure the Supabase project is configured and the database migration has been applied.</div> :
          visibleProducts.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 sm:gap-5">{visibleProducts.map(p => <ProductCard key={p.id} product={p} onAdd={onAdd}/>)}</div> :
          <div className="rounded-2xl border border-dashed border-[#d9bfb1] p-10 text-center text-[#9b7d72]">{search || category ? 'No matching products found.' : 'No products are available yet. Your catalogue will appear here once it is added.'}</div>}
      </section>
    </main>
  </>
}

function Cart({ items, setItems }: { items: CartItem[]; setItems: (items: CartItem[]) => void }) {
  const subtotal = items.reduce((sum, item) => sum + ((item.variant?.price ?? item.product.sale_price ?? item.product.base_price ?? 0) + (item.addons || []).reduce((addonSum, addon) => addonSum + addon.price, 0)) * item.quantity, 0)
  const update = (index: number, quantity: number) => setItems(items.map((item, i) => i === index ? { ...item, quantity: Math.max(1, quantity) } : item))
  const remove = (index: number) => setItems(items.filter((_, i) => i !== index))
  return <main className="mx-auto min-h-[65vh] max-w-5xl px-4 py-8 lg:px-6">
    <h1 className="text-3xl font-black">Your cart</h1>
    {!items.length ? <div className="mt-8 rounded-3xl border border-dashed border-[#d9bfb1] p-12 text-center"><ShoppingBag className="mx-auto text-[#d9bfb1]" size={48}/><h2 className="mt-3 text-xl font-bold">Your cart is empty</h2><Link to="/" className="mt-4 inline-block rounded-full bg-[#4a2c22] px-5 py-2.5 font-bold text-white no-underline">Start shopping</Link></div> :
      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_320px]">
        <div className="space-y-3">{items.map((item, i) => <div key={`${item.product.id}-${i}`} className="flex gap-4 rounded-2xl border border-[#ead8d0] bg-white p-3">
          <div className="h-24 w-24 shrink-0 rounded-xl bg-[#f7eee7]">{item.product.product_images?.[0] && <img src={item.product.product_images[0].image_url} alt="" className="h-full w-full rounded-xl object-cover"/>}</div>
          <div className="flex-1"><h3 className="font-bold">{item.product.name}</h3><p className="text-sm text-[#9b7d72]">{item.variant ? item.variant.size || item.variant.name : 'Standard'} · {item.product.preparation_hours}h preparation</p>{(item.addons || []).length > 0 && <p className="text-xs text-[#9b7d72]">Extras: {(item.addons || []).map(addon => addon.name).join(', ')}</p>}<div className="mt-3 flex items-center justify-between"><div className="flex items-center rounded-full border border-[#e2cfc4]"><button className="p-2" onClick={() => update(i, item.quantity - 1)}><Minus size={14}/></button><span className="w-8 text-center text-sm">{item.quantity}</span><button className="p-2" onClick={() => update(i, item.quantity + 1)}><Plus size={14}/></button></div><button onClick={() => remove(i)} className="p-2 text-[#b45f6c]" aria-label="Remove item"><Trash2 size={18}/></button></div></div>
        </div>)}</div>
        <aside className="h-fit rounded-2xl border border-[#ead8d0] bg-white p-5"><h2 className="font-bold">Order summary</h2><div className="mt-5 space-y-2 text-sm"><div className="flex justify-between"><span>Subtotal</span><b>{inr(subtotal)}</b></div><div className="flex justify-between"><span>Delivery</span><span>Calculated at checkout</span></div></div><p className="mt-3 text-xs text-[#9b7d72]">Coupon codes can be entered at checkout.</p><Link to="/checkout" className="mt-5 block rounded-full bg-[#d96f7e] py-3 text-center font-bold text-white no-underline">Proceed to checkout</Link></aside>
      </div>}
  </main>
}

function Checkout({ items }: { items: CartItem[] }) {
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [homeDelivery, setHomeDelivery] = useState(true)
  const [deliveryCharge, setDeliveryCharge] = useState(0)
  const [deliveryChargeLoading, setDeliveryChargeLoading] = useState(Boolean(supabase))
  const [deliveryChargeError, setDeliveryChargeError] = useState('')
  const [coupon, setCoupon] = useState('')
  const [selectedDeliveryDate, setSelectedDeliveryDate] = useState('')
  useEffect(() => {
    const client = supabase
    if (!client) return
    const loadDeliveryCharge = async () => {
      try {
        const { data, error } = await client.rpc('get_delivery_charge')
        if (error) setDeliveryChargeError(error.code === 'PGRST202'
          ? 'Apply the latest Supabase migration before using delivery charges.'
          : error.message)
        else setDeliveryCharge(data ?? 0)
      } catch (error) {
        setDeliveryChargeError(error instanceof Error ? error.message : 'Unexpected error loading the delivery charge.')
      } finally {
        setDeliveryChargeLoading(false)
      }
    }
    loadDeliveryCharge()
  }, [])
  const subtotal = items.reduce((sum, item) => sum + ((item.variant?.price ?? item.product.sale_price ?? item.product.base_price ?? 0) + (item.addons || []).reduce((addonSum, addon) => addonSum + addon.price, 0)) * item.quantity, 0)
  const earliestDate = useMemo(() => {
    const hours = Math.max(0, ...items.map(item => item.product.preparation_hours))
    const earliest = new Date(Date.now() + hours * 3600000)
    if (earliest.getSeconds() || earliest.getMilliseconds()) earliest.setMinutes(earliest.getMinutes() + 1)
    earliest.setSeconds(0, 0)
    return earliest
  }, [items])
  const earliest = earliestDate.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  const minimumDeliveryDate = new Date(earliestDate.getTime() - earliestDate.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const minimumDeliveryTime = `${String(earliestDate.getHours()).padStart(2, '0')}:${String(earliestDate.getMinutes()).padStart(2, '0')}`
  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (!supabase) { setError('Supabase is not configured.'); return }
    if (homeDelivery && deliveryChargeError) { setError(`Could not load the delivery charge: ${deliveryChargeError}`); return }
    if (homeDelivery && deliveryChargeLoading) { setError('Please wait for the delivery charge to load.'); return }
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    if (homeDelivery && !String(form.get('delivery_address') || '').trim()) { setError('Enter your delivery address.'); return }
    const deliveryDate = String(form.get('delivery_date') || '')
    const deliveryTime = String(form.get('delivery_time') || '')
    const deliveryDateTime = new Date(`${deliveryDate}T${deliveryTime}`)
    if (!deliveryDate || !deliveryTime || Number.isNaN(deliveryDateTime.getTime())) {
      setError('Choose a delivery or pickup date and time.')
      return
    }
    if (deliveryDateTime < earliestDate) {
      setError('Choose a time at or after the earliest eligible date and time.')
      return
    }
    const orderItems = items.map(item => ({
      product_id: item.product.id,
      variant_id: item.variant?.id || null,
      addon_ids: (item.addons || []).map(addon => addon.id),
      quantity: item.quantity,
    }))
    setSubmitting(true)
    const { data, error: rpcError } = await supabase.rpc('place_order', {
      p_customer_name: String(form.get('customer_name')),
      p_customer_email: String(form.get('customer_email')),
      p_customer_phone: String(form.get('customer_phone')),
      p_delivery_address: String(form.get('delivery_address') || ''),
      p_home_delivery: homeDelivery,
      p_delivery_date: deliveryDateTime.toISOString(),
      p_special_instructions: String(form.get('special_instructions') || ''),
      p_items: orderItems,
      p_coupon_code: coupon.trim() || null,
    })
    setSubmitting(false)
    if (rpcError) setError(rpcError.message)
    else if (data) setSubmitted(true)
  }
  if (submitted) return <main className="mx-auto max-w-lg px-4 py-16 text-center"><div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700"><ShieldCheck size={36}/></div><h1 className="mt-5 text-3xl font-black">Order received</h1><p className="mt-2 text-[#7d6257]">Your order must be confirmed by the secure backend before payment and fulfillment.</p><Link to="/" className="mt-5 inline-block rounded-full bg-[#4a2c22] px-6 py-3 font-bold text-white no-underline">Back to home</Link></main>
  return <main className="mx-auto max-w-5xl px-4 py-8">
    <h1 className="text-3xl font-black">Checkout</h1>
    {!items.length ? <div className="mt-6 rounded-2xl border border-dashed border-[#d9bfb1] p-8 text-center"><p>Your cart is empty.</p><Link to="/" className="mt-3 inline-block rounded-full bg-[#4a2c22] px-5 py-2.5 font-bold text-white no-underline">Continue shopping</Link></div> :
      <form onSubmit={submitOrder} className="mt-6 grid gap-6 md:grid-cols-[1fr_320px]">
        <div className="space-y-5 rounded-2xl border border-[#ead8d0] bg-white p-5">
          <h2 className="font-bold">Delivery details</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input name="customer_name" required placeholder="Full name" className="rounded-lg border border-[#dfcbbf] px-3 py-2.5"/>
            <input name="customer_phone" required type="tel" placeholder="Phone number" className="rounded-lg border border-[#dfcbbf] px-3 py-2.5"/>
            <input name="customer_email" required type="email" placeholder="Email" className="rounded-lg border border-[#dfcbbf] px-3 py-2.5 sm:col-span-2"/>
          </div>
          <fieldset>
            <legend className="text-sm font-semibold">How would you like to receive your order?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" aria-pressed={homeDelivery} onClick={() => setHomeDelivery(true)} className={`rounded-full px-4 py-2 text-sm font-bold ${homeDelivery ? 'bg-[#4a2c22] text-white' : 'border border-[#d9bfb1]'}`}>Home delivery</button>
              <button type="button" aria-pressed={!homeDelivery} onClick={() => setHomeDelivery(false)} className={`rounded-full px-4 py-2 text-sm font-bold ${!homeDelivery ? 'bg-[#4a2c22] text-white' : 'border border-[#d9bfb1]'}`}>Pickup (no home delivery)</button>
            </div>
          </fieldset>
          {homeDelivery ? <label className="block text-sm font-semibold">Delivery address<textarea name="delivery_address" required placeholder="Flat, street, city, state" className="mt-1 min-h-20 w-full rounded-lg border border-[#dfcbbf] px-3 py-2.5"/></label> : <p role="status" className="rounded-lg bg-[#fff4ed] p-3 text-sm">Pickup selected. You do not need to enter a delivery address, and no delivery charge will be added.</p>}
          {homeDelivery && deliveryChargeError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Could not load delivery charge: {deliveryChargeError}</p>}
          <label className="block text-sm font-semibold">Preferred delivery or pickup date<input name="delivery_date" required type="date" min={minimumDeliveryDate} onChange={event => setSelectedDeliveryDate(event.currentTarget.value)} className="mt-1 w-full rounded-lg border border-[#dfcbbf] px-3 py-2.5"/></label>
          <label className="block text-sm font-semibold">Preferred delivery or pickup time<input name="delivery_time" required type="time" min={selectedDeliveryDate === minimumDeliveryDate ? minimumDeliveryTime : undefined} className="mt-1 w-full rounded-lg border border-[#dfcbbf] px-3 py-2.5"/></label>
          <p className="rounded-lg bg-[#fff4ed] p-3 text-sm"><Clock3 className="mr-1 inline" size={16}/>Earliest eligible date and time: <b>{earliest}</b></p>
          <textarea name="special_instructions" placeholder="Special instructions or cake message" className="min-h-20 w-full rounded-lg border border-[#dfcbbf] px-3 py-2.5"/>
        </div>
        <aside className="h-fit rounded-2xl border border-[#ead8d0] bg-white p-5">
          <h2 className="font-bold">Payment summary</h2>
          <input value={coupon} onChange={e => setCoupon(e.target.value)} placeholder="Coupon code" className="mt-4 w-full rounded-lg border border-[#dfcbbf] px-3 py-2"/>
          <div className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><b>{inr(subtotal)}</b></div>
            <div className="flex justify-between"><span>{homeDelivery ? 'Home delivery' : 'Pickup'}</span><b>{homeDelivery ? deliveryChargeLoading ? 'Loading...' : deliveryChargeError ? 'Unavailable' : inr(deliveryCharge) : inr(0)}</b></div>
            <div className="flex justify-between border-t pt-2 font-bold"><span>Total before coupon</span><b>{homeDelivery && deliveryChargeLoading || homeDelivery && deliveryChargeError ? '—' : inr(subtotal + (homeDelivery ? deliveryCharge : 0))}</b></div>
          </div>
          {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <button disabled={submitting || homeDelivery && (deliveryChargeLoading || Boolean(deliveryChargeError))} className="mt-5 w-full rounded-full bg-[#d96f7e] py-3 font-bold text-white disabled:opacity-60">{submitting ? 'Placing order...' : 'Place order'}</button>
          <p className="mt-3 text-center text-xs text-[#9b7d72]">The bakery will confirm your preferred date and time. Coupons are applied when the order is submitted.</p>
        </aside>
      </form>}
  </main>
}

function Account() {
  const [mode, setMode] = useState<'login'|'register'>('login')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [orders, setOrders] = useState<{id:string; order_number:string; status:string; total:number; created_at:string}[]>([])
  useEffect(() => {
    const client = supabase
    if (!client) return
    client.auth.getSession().then(async ({ data }) => {
      if (!data.session) return
      setSignedIn(true)
      const { data: userOrders } = await client.from('orders').select('id,order_number,status,total,created_at').order('created_at', { ascending: false })
      setOrders(userOrders || [])
    })
  }, [])
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!supabase) { setMessage('Authentication is unavailable until Supabase is configured.'); return }
    const data = new FormData(e.currentTarget)
    const email = String(data.get('email'))
    const password = String(data.get('password'))
    setBusy(true)
    try {
      const result = mode === 'login' ? await supabase.auth.signInWithPassword({ email, password }) : await supabase.auth.signUp({ email, password })
      if (result.error) {
        setMessage(mode === 'login' && result.error.message.toLowerCase().includes('invalid login credentials')
          ? 'Email or password is incorrect. If this is your first time, choose “New customer? Create account” and register first.'
          : result.error.message)
      }
      else if (mode === 'register' && result.data.session) window.location.reload()
      else if (mode === 'register') setMessage('Email confirmation is enabled in Supabase. To skip email, turn off Confirm email under Authentication → Providers → Email in your Supabase dashboard, then register again.')
      else window.location.reload()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Authentication request failed. Check your connection and Supabase settings.')
    } finally {
      setBusy(false)
    }
  }
  const logout = async () => { await supabase?.auth.signOut(); window.location.reload() }
  if (signedIn) return <main className="mx-auto min-h-[70vh] max-w-5xl px-4 py-10"><div className="flex items-center justify-between"><h1 className="text-3xl font-black">My account</h1><button onClick={logout} className="rounded-full border border-[#d9bfb1] px-4 py-2 font-bold">Log out</button></div><section className="mt-6"><h2 className="text-xl font-bold">Order history</h2>{orders.length ? <div className="mt-3 space-y-3">{orders.map(order => <article key={order.id} className="flex items-center justify-between rounded-2xl border border-[#ead8d0] bg-white p-4"><div><b>{order.order_number}</b><p className="text-sm text-[#9b7d72]">{new Date(order.created_at).toLocaleDateString('en-IN')}</p></div><div className="text-right"><b>{inr(order.total)}</b><p className="mt-1 text-sm capitalize text-[#d96f7e]">{order.status.replaceAll('_', ' ')}</p></div></article>)}</div> : <p className="mt-4 rounded-2xl border border-dashed border-[#d9bfb1] p-8 text-center text-[#9b7d72]">You have no orders yet.</p>}</section></main>
  return <main className="mx-auto max-w-md px-4 py-12"><div className="rounded-3xl border border-[#ead8d0] bg-white p-6 shadow-sm"><h1 className="text-2xl font-black">{mode === 'login' ? 'Welcome back' : 'Create account'}</h1>{!isSupabaseConfigured && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Login is unavailable until Supabase is connected. Copy <code>.env.example</code> to <code>.env.local</code>, add your Supabase project URL and anon key, then restart the dev server.</p>}<form onSubmit={submit} className="mt-5 space-y-3"><input name="email" type="email" required placeholder="Email" className="w-full rounded-lg border border-[#dfcbbf] px-3 py-3"/><input name="password" type="password" required minLength={8} placeholder="Password" className="w-full rounded-lg border border-[#dfcbbf] px-3 py-3"/><button disabled={busy || !isSupabaseConfigured} className="w-full rounded-full bg-[#4a2c22] py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Register'}</button></form><button onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="mt-4 w-full text-sm text-[#b45f6c]">{mode === 'login' ? 'New customer? Create account' : 'Already have an account? Log in'}</button>{message && <p role="alert" className="mt-4 rounded-lg bg-[#fff4ed] p-3 text-sm">{message}</p>}</div></main>
}

type PricedOptionDraft = { name: string; price: string }

function parsePricedOptions(rows: PricedOptionDraft[], label: string) {
  return rows.flatMap((row, index) => {
    const name = row.name.trim()
    const rawPrice = row.price.trim()
    if (!name && !rawPrice) return []
    if (!name || !rawPrice) throw new Error(`Enter both the ${label.toLowerCase()} and its price on row ${index + 1}.`)

    const price = Number(rawPrice)
    if (!Number.isInteger(price) || price < 0) {
      throw new Error(`${label} price on row ${index + 1} must be a whole number of rupees.`)
    }
    return [{ name, price }]
  })
}

function productImageStoragePath(imageUrl: string) {
  const marker = '/storage/v1/object/public/product-images/'
  const markerIndex = imageUrl.indexOf(marker)
  if (markerIndex < 0) return null
  const path = imageUrl.slice(markerIndex + marker.length).split(/[?#]/)[0]
  return decodeURIComponent(path)
}

function Admin() {
  const [message, setMessage] = useState('')
  const [authorized, setAuthorized] = useState(false)
  const [activeTab, setActiveTab] = useState<'dashboard'|'products'|'orders'|'customers'|'delivery'>('dashboard')
  const [stats, setStats] = useState({ orders: 0, today: 0, sales: 0, pending: 0 })
  const [orders, setOrders] = useState<{
    id: string
    order_number: string
    customer_name: string
    customer_email: string
    customer_phone: string
    delivery_address: string | null
    home_delivery: boolean
    delivery_date: string
    special_instructions: string | null
    user_id: string | null
    total: number
    status: string
    payment_status: string
    created_at: string
    order_items?: {
      id: string
      product_name: string
      quantity: number
      line_total: number
      order_item_addons: { addon_name: string; unit_price: number; quantity: number }[]
    }[]
  }[]>([])
  const [customers, setCustomers] = useState<{id:string;email:string|null;full_name:string|null;phone:string|null;created_at:string;order_count:number}[]>([])
  const [products, setProducts] = useState<{id:string;name:string;base_price:number|null;sale_price:number|null;is_active:boolean}[]>([])
  const [categories, setCategories] = useState<{id:string;name:string}[]>([])
  const [deliveryChargeDraft, setDeliveryChargeDraft] = useState('0')
  const [sizeDrafts, setSizeDrafts] = useState<PricedOptionDraft[]>([{ name: '', price: '' }])
  const [addonDrafts, setAddonDrafts] = useState<PricedOptionDraft[]>([{ name: '', price: '' }])
  const [savingProduct, setSavingProduct] = useState(false)
  const [savingDeliveryCharge, setSavingDeliveryCharge] = useState(false)
  const [updatingProductId, setUpdatingProductId] = useState<string | null>(null)
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null)
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null)
  useEffect(() => {
    const client = supabase
    if (!client) return
    client.auth.getSession().then(async ({ data }) => {
      if (!data.session) return
      const { data: admin, error } = await client.rpc('is_admin')
      if (error) setMessage(error.message)
      else if (admin) setAuthorized(true)
      else setMessage('This account is signed in but is not authorized as an admin.')
    })
  }, [])
  useEffect(() => {
    const client = supabase
    if (!authorized || !client) return
    const load = async () => {
      const { data: allOrders, error: ordersError } = await client.from('orders')
        .select('id,order_number,customer_name,customer_email,customer_phone,delivery_address,home_delivery,delivery_date,special_instructions,user_id,total,status,payment_status,created_at,order_items(id,product_name,quantity,line_total,order_item_addons(addon_name,unit_price,quantity))')
        .order('created_at', { ascending: false })
      if (ordersError) setMessage(`Could not load orders: ${ordersError.message}`)
      const rows = allOrders || []
      setOrders(rows)
      const today = new Date().toISOString().slice(0,10)
      setStats({
        orders: rows.length,
        today: rows.filter(row => row.created_at.slice(0,10) === today).length,
        sales: rows.filter(row => row.status !== 'cancelled').reduce((sum, row) => sum + row.total, 0),
        pending: rows.filter(row => row.status === 'pending').length,
      })
      const { data: allProducts } = await client.from('products').select('id,name,base_price,sale_price,is_active').order('name')
      setProducts(allProducts || [])
      const { data: allCategories } = await client.from('categories').select('id,name').eq('is_active', true)
      setCategories(allCategories || [])
      const { data: savedDeliveryCharge, error: deliveryChargeError } = await client.rpc('get_delivery_charge')
      if (deliveryChargeError) setMessage(deliveryChargeError.code === 'PGRST202'
        ? 'Could not load delivery charge. Apply the latest Supabase migration in SQL Editor.'
        : `Could not load delivery charge: ${deliveryChargeError.message}`)
      else setDeliveryChargeDraft(String(savedDeliveryCharge ?? 0))
      const { data: customerRows, error: customerError } = await client.from('profiles').select('id,email,full_name,phone,created_at').order('created_at', { ascending: false })
      if (customerError) setMessage(customerError.message)
      else setCustomers((customerRows || []).map(customer => ({
        ...customer,
        order_count: rows.filter(order => order.user_id === customer.id).length,
      })))
    }
    load()
  }, [authorized])
  const login = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!supabase) { setMessage('Supabase authentication is not configured.'); return }
    const data = new FormData(e.currentTarget)
    const { error } = await supabase.auth.signInWithPassword({ email: String(data.get('email')), password: String(data.get('password')) })
    if (error) setMessage(error.message)
    else {
      const { data: admin, error: authorizationError } = await supabase.rpc('is_admin')
      if (authorizationError) setMessage(authorizationError.message)
      else if (admin) setAuthorized(true)
      else setMessage('This account is authenticated but not authorized as an admin.')
    }
  }
  const addProduct = async (e: FormEvent<HTMLFormElement>) => {
    const client = supabase
    if (!client) return
    e.preventDefault()
    setMessage('')
    const form = new FormData(e.currentTarget)
    const image = form.get('image')
    const imageFile = image instanceof File && image.size > 0 ? image : null
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
    if (imageFile && (!allowedTypes.includes(imageFile.type) || imageFile.size > 5 * 1024 * 1024)) {
      setMessage('Choose a JPG, PNG, or WebP image smaller than 5 MB.')
      return
    }

    let sizes: ReturnType<typeof parsePricedOptions>
    let addons: ReturnType<typeof parsePricedOptions>
    try {
      sizes = parsePricedOptions(sizeDrafts, 'Size')
      addons = parsePricedOptions(addonDrafts, 'Add-on')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Check the size and add-on price format.')
      return
    }

    setSavingProduct(true)
    try {
      const { data: product, error: insertError } = await client.from('products').insert({
        name: String(form.get('name')),
        category_id: String(form.get('category')),
        description: String(form.get('description') || ''),
        base_price: Number(form.get('price')),
        preparation_hours: Number(form.get('preparation')),
        is_active: true,
      }).select('id').single()

      if (insertError) { setMessage(insertError.message); return }

      const cleanupProduct = async (addonIds: string[] = []) => {
        const errors: string[] = []
        if (addonIds.length) {
          const { error } = await client.from('addons').delete().in('id', addonIds)
          if (error) errors.push(`Add-on cleanup failed: ${error.message}`)
        }
        const { error } = await client.from('products').delete().eq('id', product.id)
        if (error) errors.push(`Product cleanup failed: ${error.message}`)
        return errors
      }

      if (sizes.length) {
        const { error: sizeError } = await client.from('product_variants').insert(sizes.map(size => ({
          product_id: product.id,
          name: size.name,
          size: size.name,
          price: size.price,
          is_active: true,
        })))
        if (sizeError) {
          const cleanupErrors = await cleanupProduct()
          setMessage([`Could not save product sizes: ${sizeError.message}`, ...cleanupErrors].join(' '))
          return
        }
      }

      let addonIds: string[] = []
      if (addons.length) {
        const { data: savedAddons, error: addonError } = await client.from('addons')
          .insert(addons.map(addon => ({ name: addon.name, price: addon.price, is_active: true })))
          .select('id')
        if (addonError || !savedAddons) {
          const cleanupErrors = await cleanupProduct()
          setMessage([`Could not save product add-ons: ${addonError?.message || 'No add-ons were returned.'}`, ...cleanupErrors].join(' '))
          return
        }
        addonIds = savedAddons.map(addon => addon.id)
        const { error: linkError } = await client.from('product_addons').insert(addonIds.map(addon_id => ({
          product_id: product.id,
          addon_id,
        })))
        if (linkError) {
          const cleanupErrors = await cleanupProduct(addonIds)
          setMessage([`Could not link product add-ons: ${linkError.message}`, ...cleanupErrors].join(' '))
          return
        }
      }

      if (imageFile) {
        const extension = imageFile.type === 'image/jpeg' ? 'jpg' : imageFile.type === 'image/png' ? 'png' : 'webp'
        const imagePath = `${product.id}/${crypto.randomUUID()}.${extension}`
        const { error: uploadError } = await client.storage.from('product-images').upload(imagePath, imageFile, {
          contentType: imageFile.type,
          upsert: false,
        })
        if (uploadError) {
          const cleanupErrors = await cleanupProduct(addonIds)
          setMessage(cleanupErrors.length
            ? [`Image upload failed: ${uploadError.message}`, ...cleanupErrors].join(' ')
            : `Image upload failed; the incomplete product was removed. ${uploadError.message}`)
          return
        }

        const imageUrl = client.storage.from('product-images').getPublicUrl(imagePath).data.publicUrl
        const { error: imageRowError } = await client.from('product_images').insert({
          product_id: product.id,
          image_url: imageUrl,
          is_primary: true,
        })
        if (imageRowError) {
          const { error: storageCleanupError } = await client.storage.from('product-images').remove([imagePath])
          const cleanupErrors = await cleanupProduct(addonIds)
          if (storageCleanupError) cleanupErrors.push(`Image cleanup failed: ${storageCleanupError.message}`)
          setMessage(cleanupErrors.length
            ? `Saving the product photo failed: ${imageRowError.message}. ${cleanupErrors.join(' ')}`
            : `Saving the product photo failed; the incomplete product was removed. ${imageRowError.message}`)
          return
        }
      }

      window.location.reload()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the product.')
    } finally {
      setSavingProduct(false)
    }
  }
  const updateStatus = async (orderId: string, status: string) => {
    if (!supabase) return
    const { error } = await supabase.from('orders').update({ status }).eq('id', orderId)
    if (error) { setMessage(error.message); return }
    setOrders(rows => rows.map(row => row.id === orderId ? { ...row, status } : row))
  }
  const deleteOrder = async (order: typeof orders[number]) => {
    if (!supabase || deletingOrderId) return
    if (!window.confirm(`Permanently delete order ${order.order_number} and its items? This cannot be undone.`)) return

    setDeletingOrderId(order.id)
    setMessage('')
    try {
      const { error } = await supabase.from('orders').delete().eq('id', order.id)
      if (error) {
        setMessage(`Could not delete order ${order.order_number}: ${error.message}`)
        return
      }

      const remainingOrders = orders.filter(row => row.id !== order.id)
      const today = new Date().toISOString().slice(0, 10)
      setOrders(remainingOrders)
      setStats({
        orders: remainingOrders.length,
        today: remainingOrders.filter(row => row.created_at.slice(0, 10) === today).length,
        sales: remainingOrders.filter(row => row.status !== 'cancelled').reduce((sum, row) => sum + row.total, 0),
        pending: remainingOrders.filter(row => row.status === 'pending').length,
      })
      if (order.user_id) {
        setCustomers(rows => rows.map(customer => customer.id === order.user_id
          ? { ...customer, order_count: Math.max(0, customer.order_count - 1) }
          : customer))
      }
      setMessage(`Deleted order ${order.order_number}.`)
    } catch (error) {
      setMessage(error instanceof Error ? `Could not delete order ${order.order_number}: ${error.message}` : `Could not delete order ${order.order_number}.`)
    } finally {
      setDeletingOrderId(null)
    }
  }
  const saveDeliveryCharge = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) { setMessage('Supabase is not configured.'); return }
    const charge = Number(deliveryChargeDraft)
    if (!Number.isInteger(charge) || charge < 0) {
      setMessage('Enter a delivery charge of zero rupees or more.')
      return
    }
    setSavingDeliveryCharge(true)
    setMessage('')
    try {
      const { error } = await supabase.rpc('set_delivery_charge', { p_delivery_charge: charge })
      if (error) { setMessage(`Could not save delivery charge: ${error.message}`); return }
      setDeliveryChargeDraft(String(charge))
      setMessage('Fixed home delivery charge saved.')
    } catch (error) {
      setMessage(error instanceof Error ? `Could not save delivery charge: ${error.message}` : 'Could not save delivery charge.')
    } finally {
      setSavingDeliveryCharge(false)
    }
  }
  const toggleProductVisibility = async (product: {id:string;is_active:boolean}) => {
    if (!supabase) return
    setMessage('')
    setUpdatingProductId(product.id)
    try {
      const { data, error } = await supabase
        .from('products')
        .update({ is_active: !product.is_active })
        .eq('id', product.id)
        .select('id')
        .maybeSingle()
      if (error) { setMessage(`Could not update product: ${error.message}`); return }
      if (!data) { setMessage('No product was updated. Check that your account has admin access and the database migration ran.'); return }
      setProducts(rows => rows.map(row => row.id === product.id ? { ...row, is_active: !product.is_active } : row))
    } catch (error) {
      setMessage(error instanceof Error ? `Could not update product: ${error.message}` : 'Could not update product.')
    } finally {
      setUpdatingProductId(null)
    }
  }
  const deleteProduct = async (product: { id: string; name: string }) => {
    const client = supabase
    if (!client) { setMessage('Supabase is not configured.'); return }
    if (!window.confirm(`Permanently delete "${product.name}"? This cannot be undone.`)) return

    setMessage('')
    setDeletingProductId(product.id)
    try {
      const { data: existingOrderItem, error: historyError } = await client
        .from('order_items')
        .select('id')
        .eq('product_id', product.id)
        .limit(1)
        .maybeSingle()
      if (historyError) { setMessage(`Could not check product order history: ${historyError.message}`); return }
      if (existingOrderItem) {
        setMessage('This product is in an existing order and cannot be deleted. Use Active/Hidden to remove it from the shop.')
        return
      }

      const { data: images, error: imageError } = await client
        .from('product_images')
        .select('image_url')
        .eq('product_id', product.id)
      if (imageError) { setMessage(`Could not check product photos: ${imageError.message}`); return }
      const imagePaths = [...new Set((images || [])
        .map(image => productImageStoragePath(image.image_url))
        .filter((path): path is string => path !== null))]

      const { data: deletedProduct, error: deleteError } = await client
        .from('products')
        .delete()
        .eq('id', product.id)
        .select('id')
        .maybeSingle()
      if (deleteError) { setMessage(`Could not delete product: ${deleteError.message}`); return }
      if (!deletedProduct) { setMessage('Product was not deleted. Check your admin access and refresh the product list.'); return }

      setProducts(rows => rows.filter(row => row.id !== product.id))
      if (imagePaths.length) {
        const { error: storageError } = await client.storage.from('product-images').remove(imagePaths)
        if (storageError) {
          setMessage(`Product deleted, but its stored photos could not be removed: ${storageError.message}`)
          return
        }
      }
      setMessage('Product deleted.')
    } catch (error) {
      setMessage(error instanceof Error ? `Could not delete product: ${error.message}` : 'Could not delete product.')
    } finally {
      setDeletingProductId(null)
    }
  }
  if (!authorized) return <main className="min-h-[70vh] bg-[#f6efe9] px-4 py-12"><div className="mx-auto max-w-md rounded-3xl bg-white p-6 shadow-xl"><h1 className="text-2xl font-black">Admin access</h1><p className="mt-2 text-sm text-[#9b7d72]">Sign in with an account authorized in the admin_users table.</p>{!isSupabaseConfigured && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">Admin login is unavailable until Supabase is configured in <code>.env.local</code> and the database migration is applied.</p>}<form onSubmit={login} className="mt-5 space-y-3"><input name="email" type="email" required placeholder="Admin email" className="w-full rounded-lg border border-[#dfcbbf] px-3 py-3"/><input name="password" type="password" required placeholder="Password" className="w-full rounded-lg border border-[#dfcbbf] px-3 py-3"/><button disabled={!isSupabaseConfigured} className="w-full rounded-full bg-[#4a2c22] py-3 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">Secure login</button></form>{message && <p role="alert" className="mt-4 rounded-lg bg-[#fff4ed] p-3 text-sm">{message}</p>}</div></main>
  return <main className="mx-auto min-h-[70vh] max-w-7xl px-4 py-8"><div className="flex flex-wrap items-center justify-between gap-4"><h1 className="text-3xl font-black">Admin dashboard</h1><button onClick={async () => { await supabase?.auth.signOut(); window.location.reload() }} className="rounded-full border border-[#d9bfb1] px-4 py-2 font-bold">Log out</button></div>{message && <p role="alert" className="mt-4 rounded-lg bg-[#fff4ed] p-3 text-sm text-[#9b6256]">{message}</p>}<nav className="mt-5 flex overflow-x-auto gap-2">{(['dashboard','products','orders','customers','delivery'] as const).map(tab => <button key={tab} onClick={() => setActiveTab(tab)} className={`rounded-full px-4 py-2 text-sm font-bold capitalize ${activeTab === tab ? 'bg-[#4a2c22] text-white' : 'border border-[#d9bfb1] bg-white'}`}>{tab}</button>)}</nav>
    {activeTab === 'dashboard' && <section className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">{[{label:'Total orders',value:stats.orders},{label:"Today's orders",value:stats.today},{label:'Total sales',value:inr(stats.sales)},{label:'Pending',value:stats.pending}].map(card => <article key={card.label} className="rounded-2xl border border-[#ead8d0] bg-white p-5"><p className="text-sm text-[#9b7d72]">{card.label}</p><b className="mt-2 block text-2xl">{card.value}</b></article>)}</section>}
    {activeTab === 'products' && <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">{products.map(product => <article key={product.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ead8d0] bg-white p-4"><div><b>{product.name}</b><p className="text-sm text-[#9b7d72]">{productPriceLabel(product.sale_price, product.base_price)}</p></div><div className="flex items-center gap-2"><button disabled={updatingProductId === product.id || deletingProductId === product.id} onClick={() => toggleProductVisibility(product)} className={`rounded-full px-3 py-1 text-xs font-bold disabled:opacity-60 ${product.is_active?'bg-emerald-100 text-emerald-700':'bg-gray-100 text-gray-600'}`}>{updatingProductId === product.id ? 'Saving...' : product.is_active?'Active':'Hidden'}</button><button disabled={deletingProductId === product.id || updatingProductId === product.id} onClick={() => deleteProduct(product)} className="rounded-full border border-red-200 px-3 py-1 text-xs font-bold text-red-700 disabled:opacity-60">{deletingProductId === product.id ? 'Deleting...' : 'Delete'}</button></div></article>)}</div>
      <form onSubmit={addProduct} className="h-fit space-y-3 rounded-2xl border border-[#ead8d0] bg-white p-5">
        <h2 className="font-bold">Add product</h2>
        <input name="name" required placeholder="Product name" className="w-full rounded-lg border px-3 py-2"/>
        <select name="category" required className="w-full rounded-lg border px-3 py-2"><option value="">Category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
        <input name="price" required type="number" min="0" step="1" placeholder="Base price (used without sizes)" className="w-full rounded-lg border px-3 py-2"/>
        <input name="preparation" required type="number" min="0" step="1" defaultValue="24" placeholder="Preparation hours" className="w-full rounded-lg border px-3 py-2"/>
        <textarea name="description" placeholder="Description" className="w-full rounded-lg border px-3 py-2"/>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Optional sizes and prices</legend>
          {sizeDrafts.map((row, index) => <div key={index} className="grid grid-cols-[minmax(0,1fr)_100px_auto] gap-2">
            <input value={row.name} onChange={event => { const name = event.currentTarget.value; setSizeDrafts(rows => rows.map((item, rowIndex) => rowIndex === index ? { ...item, name } : item)) }} placeholder="Size (e.g. 250 gm)" aria-label={`Size ${index + 1}`} className="min-w-0 rounded-lg border px-2 py-2"/>
            <input value={row.price} onChange={event => { const price = event.currentTarget.value; setSizeDrafts(rows => rows.map((item, rowIndex) => rowIndex === index ? { ...item, price } : item)) }} type="number" min="0" step="1" placeholder="Price ₹" aria-label={`Size ${index + 1} price`} className="min-w-0 rounded-lg border px-2 py-2"/>
            {sizeDrafts.length > 1 && <button type="button" onClick={() => setSizeDrafts(rows => rows.filter((_, rowIndex) => rowIndex !== index))} aria-label={`Remove size ${index + 1}`} className="rounded-lg border px-2">×</button>}
          </div>)}
          <button type="button" onClick={() => setSizeDrafts(rows => [...rows, { name: '', price: '' }])} className="text-sm font-semibold text-[#b45f6c]">+ Add size</button>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Optional add-ons and prices</legend>
          {addonDrafts.map((row, index) => <div key={index} className="grid grid-cols-[minmax(0,1fr)_100px_auto] gap-2">
            <input value={row.name} onChange={event => { const name = event.currentTarget.value; setAddonDrafts(rows => rows.map((item, rowIndex) => rowIndex === index ? { ...item, name } : item)) }} placeholder="Add-on (e.g. Candle)" aria-label={`Add-on ${index + 1}`} className="min-w-0 rounded-lg border px-2 py-2"/>
            <input value={row.price} onChange={event => { const price = event.currentTarget.value; setAddonDrafts(rows => rows.map((item, rowIndex) => rowIndex === index ? { ...item, price } : item)) }} type="number" min="0" step="1" placeholder="Price ₹" aria-label={`Add-on ${index + 1} price`} className="min-w-0 rounded-lg border px-2 py-2"/>
            {addonDrafts.length > 1 && <button type="button" onClick={() => setAddonDrafts(rows => rows.filter((_, rowIndex) => rowIndex !== index))} aria-label={`Remove add-on ${index + 1}`} className="rounded-lg border px-2">×</button>}
          </div>)}
          <button type="button" onClick={() => setAddonDrafts(rows => [...rows, { name: '', price: '' }])} className="text-sm font-semibold text-[#b45f6c]">+ Add add-on</button>
        </fieldset>
        <label className="block text-sm font-medium">Product photo <span className="font-normal text-[#9b7d72]">(optional: JPG, PNG or WebP; max 5 MB)</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#f6e8e2] file:px-4 file:py-2 file:font-semibold"/></label>
        <button disabled={savingProduct} className="w-full rounded-full bg-[#4a2c22] py-2.5 font-bold text-white disabled:opacity-60">{savingProduct?'Saving...':'Add product'}</button>
      </form>
    </section>}
    {activeTab === 'orders' && <section className="mt-6 space-y-3">{orders.map(order => <article key={order.id} className="grid gap-3 rounded-2xl border border-[#ead8d0] bg-white p-4 md:grid-cols-[1fr_auto]">
      <div>
        <b>{order.order_number}</b><p className="text-sm text-[#9b7d72]">{order.customer_name}</p>
        <div className="mt-2 space-y-1 break-words text-sm text-[#7d6257]">
          <p><b>Phone:</b> <a className="underline" href={`tel:${order.customer_phone}`}>{order.customer_phone}</a></p>
          <p><b>Email:</b> <a className="underline" href={`mailto:${order.customer_email}`}>{order.customer_email}</a></p>
          <p><b>{order.home_delivery ? 'Home delivery' : 'Pickup'}:</b> {new Date(order.delivery_date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
          {order.home_delivery && <p><b>Address:</b> {order.delivery_address || 'No address provided'}</p>}
          {order.special_instructions && <p><b>Instructions:</b> {order.special_instructions}</p>}
        </div>
        {order.order_items?.length ? <ul className="mt-3 space-y-2 text-sm">{order.order_items.map(item => <li key={item.id}>
          <div className="flex justify-between gap-3"><span>{item.quantity} × {item.product_name}</span><b>{inr(item.line_total)}</b></div>
          {item.order_item_addons.length > 0 && <p className="text-xs text-[#9b7d72]">Extras: {item.order_item_addons.map(addon => `${addon.quantity} × ${addon.addon_name} (${inr(addon.unit_price)} each)`).join(', ')}</p>}
        </li>)}</ul> : null}
      </div>
      <div className="flex flex-wrap items-start gap-3 md:flex-col md:items-end"><div className="text-right"><b>{inr(order.total)}</b><p className="text-sm capitalize text-[#9b7d72]">Payment: {order.payment_status.replaceAll('_', ' ')}</p></div><select value={order.status} onChange={e => updateStatus(order.id,e.target.value)} className="rounded-lg border px-2 py-1"><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="preparing">Preparing</option><option value="ready">Ready</option><option value="out_for_delivery">Out for delivery</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option></select><button type="button" disabled={deletingOrderId !== null} onClick={() => deleteOrder(order)} className="rounded-full border border-red-200 px-3 py-1 text-sm font-bold text-red-700 disabled:opacity-60">{deletingOrderId === order.id ? 'Deleting...' : 'Delete'}</button></div>
    </article>)}</section>}
    {activeTab === 'customers' && <section className="mt-6"><h2 className="text-xl font-bold">Registered customers</h2><p className="mt-1 text-sm text-[#9b7d72]">Customer passwords are private and are never visible to admins.</p>{customers.length ? <div className="mt-4 space-y-3">{customers.map(customer => <article key={customer.id} className="grid gap-2 rounded-2xl border border-[#ead8d0] bg-white p-4 md:grid-cols-[1fr_1fr_auto] md:items-center"><div><b>{customer.full_name || 'Customer'}</b><p className="text-sm text-[#7d6257]">{customer.email || 'Email unavailable'}</p><p className="text-xs text-[#9b7d72]">{customer.phone || 'No phone saved'} · joined {new Date(customer.created_at).toLocaleDateString('en-IN')}</p></div><span className="text-sm">{customer.order_count} order{customer.order_count === 1 ? '' : 's'}</span><button onClick={() => setActiveTab('orders')} className="rounded-full border border-[#d9bfb1] px-4 py-2 text-sm font-bold">View orders</button></article>)}</div> : <p className="mt-3 rounded-2xl border border-dashed border-[#d9bfb1] bg-white p-8 text-center text-[#9b7d72]">No customer accounts found yet. Run the customer admin-view migration to sync registered users.</p>}</section>}
    {activeTab === 'delivery' && <section className="mt-6 max-w-xl rounded-2xl border border-[#ead8d0] bg-white p-6">
      <h2 className="text-xl font-bold">Fixed home delivery charge</h2>
      <p className="mt-1 text-sm text-[#9b7d72]">Set one fee in rupees for each home-delivery order. Pickup orders have no delivery charge.</p>
      <form onSubmit={saveDeliveryCharge} className="mt-5 space-y-3">
        <label className="block text-sm font-semibold">Delivery charge (₹)<input value={deliveryChargeDraft} onChange={event => setDeliveryChargeDraft(event.target.value)} type="number" min="0" step="1" required className="mt-1 w-full rounded-lg border px-3 py-2"/></label>
        <button disabled={savingDeliveryCharge} className="rounded-full bg-[#4a2c22] px-5 py-2.5 font-bold text-white disabled:opacity-60">{savingDeliveryCharge ? 'Saving...' : 'Save delivery charge'}</button>
      </form>
    </section>}
  </main>
}

function App() {
  const [cart, setCart] = useState<CartItem[]>([])
  const add = (product: Product, variant?: ProductVariant, addons: ProductAddon[] = []) => setCart(prev => {
    const existing = prev.findIndex(item => item.product.id === product.id
      && item.variant?.id === variant?.id
      && (item.addons || []).length === addons.length
      && (item.addons || []).every(addon => addons.some(selected => selected.id === addon.id)))
    if (existing >= 0) return prev.map((item, i) => i === existing ? { ...item, quantity: item.quantity + 1 } : item)
    return [...prev, { product, quantity: 1, variant, addons }]
  })
  return <BrowserRouter basename={import.meta.env.PROD ? import.meta.env.BASE_URL.replace(/\/$/, '') : '/'}><div className="min-h-screen bg-[#fffaf5]"><Header cartCount={cart.reduce((n, item) => n + item.quantity, 0)}/><Routes>
    <Route path="/" element={<Home onAdd={add}/>}/>
    <Route path="/products/:category" element={<Home onAdd={add}/>}/>
    <Route path="/cart" element={<Cart items={cart} setItems={setCart}/>}/>
    <Route path="/checkout" element={<Checkout items={cart}/>}/>
    <Route path="/account" element={<Account/>}/>
    <Route path="/admin" element={<Admin/>}/>
    <Route path="/affiliate" element={<Navigate to="/" replace/>}/>
  </Routes><Footer/></div></BrowserRouter>
}

export default App
