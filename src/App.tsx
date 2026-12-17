import { useCallback, useEffect, useState } from 'react';
import { BrandLogo } from './components/BrandLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/PWAWidgets';
import { SEED_CATEGORIES } from './data/seedCatalog';
import { useDeviceShell } from './hooks/useDeviceShell';
import { DesktopAppShell } from './layouts/desktop/DesktopAppShell';
import { AndroidAppShell } from './layouts/mobile/AndroidAppShell';
import { logOut, onAuthStateChanged, type LocalUser } from './lib/localAuth';
import { AIAssistantPanel } from './modules/ai-assistant/AIAssistantPanel';
import { computeListingExpiry, isListingExpired } from './modules/listings/expiry';
import { ROLE_CONFIGS } from './modules/navigation/roleMenus';
import { getDashboardTab, parsePathToRoute } from './modules/navigation/routes';
import { AdminConsolePage } from './pages/admin/AdminConsolePage';
import { CorporateCustomerDashboard } from './pages/corporate-customer/CorporateCustomerDashboard';
import { LargeSellerDashboard } from './pages/large-seller/LargeSellerDashboard';
import { PrivateCustomerDashboard } from './pages/private-customer/PrivateCustomerDashboard';
import { AuthPage } from './pages/public/AuthPage';
import { HomePage } from './pages/public/HomePage';
import { ListingDetailView, PartDetailView, SellersDirectoryView, StaticInfoPage } from './pages/public/PublicPages';
import { SearchPage } from './pages/public/SearchPage';
import { SmallSellerDashboard } from './pages/small-seller/SmallSellerDashboard';
import {
  addFavorite,
  addSellerInventoryItem,
  createConversation,
  createOrUpdateUserProfile,
  createPurchaseRequest,
  createReview,
  createWarehouse,
  fetchActiveListings,
  fetchBuyerRequests,
  fetchCategories,
  fetchConversationMessages,
  fetchOffersForUser,
  fetchOpenRequestsForSellers,
  fetchParts,
  fetchPublicSellers,
  fetchReviews,
  fetchSellerInventory,
  fetchSellerListings,
  fetchUserConversations,
  fetchUserFavorites,
  fetchUserNotifications,
  fetchWarehouses,
  getUserProfile,
  markNotificationRead,
  publishListing24h,
  removeFavorite,
  renewListing24h,
  sendConversationMessage,
  submitReport,
  submitSellerOffer,
  updateOfferStatus,
} from './services/dataService';
import {
  createPromotionalAd,
  deletePromotionalAd,
  fetchPromotionalAds,
  fetchMediaStatus,
} from './services/localMediaService';
import type {
  Category,
  ChatMessage,
  Conversation,
  FavoriteItem,
  InventoryItem,
  Listing,
  NotificationItem,
  Part,
  PromotionalAd,
  PurchaseRequest,
  ReviewItem,
  SellerOffer,
  UserProfile,
  Warehouse,
} from './types/domain';

export default function App() {
  const { shell, setShellOverride } = useDeviceShell();
  const isMobile = shell === 'android';

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ydk_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('ydk_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const [route, setRoute] = useState<string>(() => {
    if (typeof window === 'undefined') return 'home';
    return parsePathToRoute(window.location.pathname);
  });

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathToRoute(window.location.pathname));
      setActiveRoleTab(getDashboardTab(window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (route !== 'dashboard') return;
    setActiveRoleTab(getDashboardTab(window.location.search));
  }, [route]);

  const navigate = useCallback((nextRoute: string) => {
    setRoute(nextRoute);
    setSelectedPart(null);
    setSelectedListing(null);
    const targetPath = nextRoute === 'home' ? '/' : `/${nextRoute}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Strict YadakimoonAuth Auth & Profile Gate State
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [yadakimoonAuthUser, setYadakimoonAuthUser] = useState<LocalUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [activeRoleTab, setActiveRoleTab] = useState('overview');

  const selectRoleTab = useCallback((tabId: string) => {
    setActiveRoleTab(tabId);
    if (window.location.pathname === '/dashboard') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tabId);
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    }
  }, []);

  // YadakimoonMedia Media & Promotional Ads State
  const [mediaConfigured, setYadakimoonMediaConfigured] = useState(false);
  const [ads, setAds] = useState<PromotionalAd[]>([]);

  // Live Firestore Marketplace Datasets (zero fake/demo rows)
  const [categories, setCategories] = useState<Category[]>(SEED_CATEGORIES);
  const [parts, setParts] = useState<Part[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [sellers, setSellers] = useState<UserProfile[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [offers, setOffers] = useState<SellerOffer[]>([]);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessage[]>>({});
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  // Shared Search & Detail Navigation State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'INTERNAL' | 'WEB'>('INTERNAL');
  const [searchCategoryId, setSearchCategoryId] = useState('');
  const [selectedPart, setSelectedPart] = useState<Part | null>(null);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [selectedSeller, setSelectedSeller] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (route !== 'search') return;
    const query = new URLSearchParams(window.location.search).get('q')?.trim();
    if (query) {
      setSearchQuery(query);
      setSearchMode('WEB');
    }
  }, [route]);

  const resetAllMarketplaceData = useCallback(() => {
    setUserProfile(null);
    setAds([]);
    setYadakimoonMediaConfigured(false);
    setParts([]);
    setListings([]);
    setSellers([]);
    setReviews([]);
    setRequests([]);
    setOffers([]);
    setFavorites([]);
    setNotifications([]);
    setConversations([]);
    setMessagesByConv({});
    setInventory([]);
    setWarehouses([]);
    setSelectedPart(null);
    setSelectedListing(null);
    setSelectedSeller(null);
  }, []);

  const loadMarketplaceCatalog = useCallback(async () => {
    try {
      const [catsRes, partsRes, lstRes, selRes, revRes] = await Promise.allSettled([
        fetchCategories(),
        fetchParts(),
        fetchActiveListings(),
        fetchPublicSellers(),
        fetchReviews(),
      ]);
      if (catsRes.status === 'fulfilled' && catsRes.value.length > 0) setCategories(catsRes.value);
      if (partsRes.status === 'fulfilled') setParts(partsRes.value);
      if (lstRes.status === 'fulfilled') setListings(lstRes.value);
      if (selRes.status === 'fulfilled') setSellers(selRes.value);
      if (revRes.status === 'fulfilled') setReviews(revRes.value);
    } catch {
      // ignore transient network failure
    }
  }, []);

  const loadYadakimoonMediaAdsAndStatus = useCallback(async () => {
    try {
      const [adsRes, statusRes] = await Promise.allSettled([
        fetchPromotionalAds(),
        fetchMediaStatus(),
      ]);
      if (adsRes.status === 'fulfilled') {
        setAds(adsRes.value.ads);
        setYadakimoonMediaConfigured(adsRes.value.mediaConfigured);
      }
      if (statusRes.status === 'fulfilled') {
        setYadakimoonMediaConfigured(statusRes.value.configured);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  const loadAuthenticatedUserData = useCallback(
    async (uid: string) => {
      setProfileLoading(true);
      try {
        const prof = await getUserProfile(uid);
        setUserProfile(prof);
        if (!prof) return;

        await Promise.allSettled([loadMarketplaceCatalog(), loadYadakimoonMediaAdsAndStatus()]);

        const [favRes, notifRes, convRes] = await Promise.allSettled([
          fetchUserFavorites(uid),
          fetchUserNotifications(uid),
          fetchUserConversations(uid),
        ]);
        if (favRes.status === 'fulfilled') setFavorites(favRes.value);
        if (notifRes.status === 'fulfilled') setNotifications(notifRes.value);
        if (convRes.status === 'fulfilled') setConversations(convRes.value);

        if (prof.role === 'PRIVATE_CUSTOMER' || prof.role === 'CORPORATE_CUSTOMER') {
          const [reqRes, offRes] = await Promise.allSettled([
            fetchBuyerRequests(uid),
            fetchOffersForUser(uid, 'buyer'),
          ]);
          if (reqRes.status === 'fulfilled') setRequests(reqRes.value);
          if (offRes.status === 'fulfilled') setOffers(offRes.value);
        } else {
          const [myLstRes, openReqRes, offRes, invRes, whRes] = await Promise.allSettled([
            fetchSellerListings(uid),
            fetchOpenRequestsForSellers(),
            fetchOffersForUser(uid, 'seller'),
            fetchSellerInventory(uid),
            fetchWarehouses(uid),
          ]);
          if (myLstRes.status === 'fulfilled') {
            setListings((prev) => {
              const byId = new Map(prev.map((x) => [x.id, x]));
              myLstRes.value.forEach((x) => byId.set(x.id, x));
              return Array.from(byId.values());
            });
          }
          if (openReqRes.status === 'fulfilled') setRequests(openReqRes.value);
          if (offRes.status === 'fulfilled') setOffers(offRes.value);
          if (invRes.status === 'fulfilled') setInventory(invRes.value);
          if (whRes.status === 'fulfilled') setWarehouses(whRes.value);
        }
      } catch {
        // preserve UI gracefully
      } finally {
        setProfileLoading(false);
      }
    },
    [loadMarketplaceCatalog, loadYadakimoonMediaAdsAndStatus],
  );

  const handleAuthenticated = useCallback(
    (user: LocalUser) => {
      setYadakimoonAuthUser(user);
      setAuthReady(true);
      setProfileLoading(true);
      void loadAuthenticatedUserData(user.uid);
      navigate('dashboard');
    },
    [loadAuthenticatedUserData, navigate],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged((u) => {
      setYadakimoonAuthUser(u);
      setAuthReady(true);
      if (u) {
        setProfileLoading(true);
        void loadAuthenticatedUserData(u.uid);
        if (window.location.pathname === '/auth' || window.location.pathname === '/') {
          navigate('dashboard');
        }
      } else {
        setProfileLoading(false);
        resetAllMarketplaceData();
      }
    });
    return () => unsub();
  }, [loadAuthenticatedUserData, navigate, resetAllMarketplaceData]);

  const handleLogout = useCallback(() => {
    void logOut();
    resetAllMarketplaceData();
    navigate('home');
  }, [navigate, resetAllMarketplaceData]);

  // Authenticated Firestore & YadakimoonMedia Handlers
  const handleCreateRequest = async (
    reqInput: Omit<PurchaseRequest, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'offersCount'>,
  ): Promise<string> => {
    if (!yadakimoonAuthUser || !userProfile) return '';
    const id = await createPurchaseRequest(reqInput);
    const item: PurchaseRequest = {
      ...reqInput,
      id,
      status: 'OPEN',
      offersCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setRequests((prev) => [item, ...prev]);
    return id;
  };

  const handlePublishListing = async (
    input: Omit<Listing, 'id' | 'createdAt' | 'updatedAt' | 'expiresAt' | 'status'>,
  ): Promise<string> => {
    if (!yadakimoonAuthUser || !userProfile) return '';
    const now = Date.now();
    const id = await publishListing24h({ ...input, negotiable: Boolean(input.negotiable) });
    setListings((prev) => [
      { ...input, id, status: 'ACTIVE', createdAt: now, updatedAt: now, expiresAt: computeListingExpiry(now) },
      ...prev,
    ]);
    return id;
  };

  const handleRenewListing = async (listingId: string) => {
    if (!yadakimoonAuthUser || !userProfile) return;
    await renewListing24h(listingId);
    const nextExp = computeListingExpiry(Date.now());
    setListings((prev) =>
      prev.map((l) => (l.id === listingId ? { ...l, status: 'ACTIVE', expiresAt: nextExp, updatedAt: Date.now() } : l)),
    );
  };

  const handleCreateAd = async (input: {
    title: string;
    subtitle?: string;
    oemCode?: string;
    mediaUrl: string;
    mediaType: 'image' | 'video';
    city: string;
    placement: PromotionalAd['placement'];
    durationHours?: number;
    sellerName: string;
  }) => {
    const created = await createPromotionalAd(input);
    setAds((prev) => [created, ...prev]);
  };

  const handleDeleteAd = async (adId: string) => {
    await deletePromotionalAd(adId);
    setAds((prev) => prev.filter((a) => a.id !== adId));
  };

  const handleSubmitOffer = async (input: {
    requestId: string;
    buyerId: string;
    unitPriceToman: number;
    availableQty: number;
    deliveryDays: number;
    notes: string;
  }): Promise<string> => {
    if (!yadakimoonAuthUser || !userProfile) return '';
    const id = await submitSellerOffer({
      ...input,
      sellerId: userProfile.uid,
      sellerName: userProfile.businessName || userProfile.displayName,
    });
    setOffers((prev) => [
      {
        id,
        requestId: input.requestId,
        buyerId: input.buyerId,
        sellerId: userProfile.uid,
        sellerName: userProfile.businessName || userProfile.displayName,
        unitPriceToman: input.unitPriceToman,
        availableQty: input.availableQty,
        deliveryDays: input.deliveryDays,
        notes: input.notes,
        status: 'PENDING',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      ...prev,
    ]);
    return id;
  };

  const handleUpdateOfferStatus = async (offerId: string, status: SellerOffer['status']) => {
    if (!yadakimoonAuthUser || !userProfile) return;
    await updateOfferStatus(offerId, status);
    setOffers((prev) => prev.map((o) => (o.id === offerId ? { ...o, status } : o)));
  };

  const handleLoadMessages = useCallback(
    async (convId: string) => {
      if (!yadakimoonAuthUser || !userProfile) return;
      const msgs = await fetchConversationMessages(convId);
      setMessagesByConv((prev) => ({ ...prev, [convId]: msgs }));
    },
    [yadakimoonAuthUser, userProfile],
  );

  const handleSendMessage = async (convId: string, text: string, partRefCode?: string) => {
    if (!yadakimoonAuthUser || !userProfile) return;
    await sendConversationMessage(convId, userProfile.uid, userProfile.displayName, text);
    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}`,
      senderId: userProfile.uid,
      senderName: userProfile.displayName,
      partRefCode,
      text,
      createdAt: Date.now(),
    };
    setMessagesByConv((prev) => ({ ...prev, [convId]: [...(prev[convId] || []), newMsg] }));
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, lastMessage: text, updatedAt: Date.now() } : c)),
    );
  };

  const handleStartConversation = async (targetUid: string, targetName: string, subject: string): Promise<string> => {
    if (!yadakimoonAuthUser || !userProfile) return '';
    const id = await createConversation({
      participantA: userProfile.uid,
      participantAName: userProfile.displayName,
      participantB: targetUid,
      participantBName: targetName,
      subject,
    });
    setConversations((prev) => [
      {
        id,
        participantA: userProfile.uid,
        participantB: targetUid,
        participantAName: userProfile.displayName,
        participantBName: targetName,
        subject,
        lastMessage: 'شروع گفت‌وگو',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      ...prev,
    ]);
    return id;
  };

  const handleSaveProfile = async (patch: Partial<UserProfile>) => {
    if (!yadakimoonAuthUser || !userProfile) return;
    const merged = { ...userProfile, ...patch };
    await createOrUpdateUserProfile({
      uid: yadakimoonAuthUser.uid,
      displayName: merged.displayName,
      role: merged.role,
      city: merged.city,
      businessName: merged.businessName,
      businessType: merged.businessType,
      email: yadakimoonAuthUser.email || '',
      isNew: false,
    });
    setUserProfile(merged);
  };

  // Hidden Admin Console (never rendered inside user navigation shells)
  if (route === 'admin') {
    return (
      <ErrorBoundary>
        <AdminConsolePage
          yadakimoonAuthUser={yadakimoonAuthUser}
          mediaConfigured={mediaConfigured}
          categories={categories}
          parts={parts}
          listings={listings}
          sellers={sellers}
          requests={requests}
          ads={ads}
          onDeleteAd={handleDeleteAd}
          onRefreshData={loadMarketplaceCatalog}
          onReturnPublic={() => navigate('home')}
        />
        <OfflineIndicator />
      </ErrorBoundary>
    );
  }

  // Gate 1: Wait until YadakimoonAuth Auth & Profile status resolves cleanly
  if (!authReady || (yadakimoonAuthUser && profileLoading)) {
    return (
      <ErrorBoundary>
        <div
          dir="rtl"
          className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center gap-4 p-6"
        >
          <BrandLogo size="md" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            در حال بررسی وضعیت احراز هویت و بارگذاری حساب کاربری...
          </p>
        </div>
        <OfflineIndicator />
      </ErrorBoundary>
    );
  }

  // Gate 2: STRICT AUTH-FIRST GATE — No services, search, listings, or dashboards load before Auth + Role Onboarding
  if (!yadakimoonAuthUser || !userProfile) {
    return (
      <ErrorBoundary>
        <div
          dir="rtl"
          className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4"
        >
          <AuthPage
            yadakimoonAuthUser={yadakimoonAuthUser}
            existingProfile={userProfile}
            onAuthenticated={handleAuthenticated}
            onProfileSaved={async () => {
              if (yadakimoonAuthUser) {
                await loadAuthenticatedUserData(yadakimoonAuthUser.uid);
              }
              setActiveRoleTab('overview');
              navigate('dashboard');
            }}
            onLogout={handleLogout}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
          />
        </div>
        <OfflineIndicator />
      </ErrorBoundary>
    );
  }

  // Authenticated Application Experience
  const activeProfile = userProfile;
  const activeRole = activeProfile.role;
  const roleConfig = ROLE_CONFIGS[activeRole];
  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  const renderMainContent = () => {
    if (selectedPart) {
      const relatedListings = listings.filter(
        (l) =>
          l.status === 'ACTIVE' &&
          !isListingExpired(l) &&
          (l.partId === selectedPart.id || l.oemCode === selectedPart.oemNumber),
      );
      const isFav = favorites.some((f) => f.targetId === selectedPart.id);
      return (
        <PartDetailView
          part={selectedPart}
          categories={categories}
          relatedListings={relatedListings}
          isFavorite={isFav}
          onToggleFavorite={() => {
            if (isFav) {
              const found = favorites.find((f) => f.targetId === selectedPart.id);
              if (found) {
                void removeFavorite(found.id);
                setFavorites((prev) => prev.filter((f) => f.id !== found.id));
              }
            } else {
              const fav: FavoriteItem = {
                id: `fav_${Date.now()}`,
                userId: activeProfile.uid,
                targetType: 'PART',
                targetId: selectedPart.id,
                title: selectedPart.nameFa,
                subtitle: `OEM: ${selectedPart.oemNumber}`,
                createdAt: Date.now(),
              };
              void addFavorite({
                userId: activeProfile.uid,
                targetType: 'PART',
                targetId: selectedPart.id,
                title: selectedPart.nameFa,
                subtitle: `OEM: ${selectedPart.oemNumber}`,
              });
              setFavorites((prev) => [fav, ...prev]);
            }
          }}
          onOpenListing={(l) => {
            setSelectedPart(null);
            setSelectedListing(l);
          }}
          onBack={() => setSelectedPart(null)}
        />
      );
    }

    if (selectedListing) {
      return (
        <ListingDetailView
          listing={selectedListing}
          onContactSeller={(l) => {
            void handleStartConversation(l.sellerId, l.sellerName, `استعلام آگهی: ${l.title}`).then(() => {
              setSelectedListing(null);
              setActiveRoleTab('chat');
              navigate('dashboard');
            });
          }}
          onReportListing={async (listingId, reason) => {
            await submitReport({
              reporterId: activeProfile.uid,
              targetType: 'LISTING',
              targetId: listingId,
              reason,
            });
          }}
          onBack={() => setSelectedListing(null)}
        />
      );
    }

    if (route === 'dashboard') {
      switch (activeProfile.role) {
        case 'PRIVATE_CUSTOMER':
          return (
            <PrivateCustomerDashboard
              isMobile={isMobile}
              mediaConfigured={mediaConfigured}
              authEmail={yadakimoonAuthUser?.email}
              emailVerified={yadakimoonAuthUser?.emailVerified}
              activeTab={activeRoleTab}
              onChangeTab={setActiveRoleTab}
              profile={activeProfile}
              categories={categories}
              parts={parts}
              listings={listings}
              sellers={sellers}
              reviews={reviews}
              requests={requests}
              offers={offers}
              favorites={favorites}
              notifications={notifications}
              conversations={conversations}
              messagesByConv={messagesByConv}
              onOpenPart={setSelectedPart}
              onOpenListing={setSelectedListing}
              onCreateRequest={handleCreateRequest}
              onUpdateOfferStatus={handleUpdateOfferStatus}
              onRemoveFavorite={async (favId) => {
                await removeFavorite(favId);
                setFavorites((prev) => prev.filter((f) => f.id !== favId));
              }}
              onMarkNotificationRead={async (id) => {
                await markNotificationRead(id);
                setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
              }}
              onLoadMessages={handleLoadMessages}
              onSendMessage={handleSendMessage}
              onStartConversation={handleStartConversation}
              onSubmitReview={async (sellerId, rating, comment) => {
                await createReview({
                  sellerId,
                  buyerId: activeProfile.uid,
                  buyerName: activeProfile.displayName,
                  rating,
                  comment,
                });
                setReviews((prev) => [
                  {
                    id: `rev_${Date.now()}`,
                    sellerId,
                    buyerId: activeProfile.uid,
                    buyerName: activeProfile.displayName,
                    rating,
                    comment,
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                  },
                  ...prev,
                ]);
              }}
              onSaveProfile={handleSaveProfile}
            />
          );
        case 'CORPORATE_CUSTOMER':
          return (
            <CorporateCustomerDashboard
              isMobile={isMobile}
              mediaConfigured={mediaConfigured}
              authEmail={yadakimoonAuthUser?.email}
              emailVerified={yadakimoonAuthUser?.emailVerified}
              activeTab={activeRoleTab}
              onChangeTab={setActiveRoleTab}
              profile={activeProfile}
              categories={categories}
              parts={parts}
              listings={listings}
              sellers={sellers}
              reviews={reviews}
              requests={requests}
              offers={offers}
              conversations={conversations}
              messagesByConv={messagesByConv}
              onOpenPart={setSelectedPart}
              onOpenListing={setSelectedListing}
              onCreateRequest={handleCreateRequest}
              onUpdateOfferStatus={handleUpdateOfferStatus}
              onLoadMessages={handleLoadMessages}
              onSendMessage={handleSendMessage}
              onStartConversation={handleStartConversation}
              onSubmitReview={async (sellerId, rating, comment) => {
                await createReview({
                  sellerId,
                  buyerId: activeProfile.uid,
                  buyerName: activeProfile.displayName,
                  rating,
                  comment,
                });
                setReviews((prev) => [
                  {
                    id: `rev_${Date.now()}`,
                    sellerId,
                    buyerId: activeProfile.uid,
                    buyerName: activeProfile.displayName,
                    rating,
                    comment,
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                  },
                  ...prev,
                ]);
              }}
              onSaveProfile={handleSaveProfile}
            />
          );
        case 'SMALL_SELLER':
          return (
            <SmallSellerDashboard
              isMobile={isMobile}
              mediaConfigured={mediaConfigured}
              authEmail={yadakimoonAuthUser?.email}
              emailVerified={yadakimoonAuthUser?.emailVerified}
              activeTab={activeRoleTab}
              onChangeTab={setActiveRoleTab}
              profile={activeProfile}
              categories={categories}
              parts={parts}
              listings={listings}
              sellers={sellers}
              openRequests={requests}
              inventory={inventory}
              myOffers={offers}
              ads={ads}
              conversations={conversations}
              messagesByConv={messagesByConv}
              onPublishListing={handlePublishListing}
              onRenewListing={handleRenewListing}
              onCreateAd={handleCreateAd}
              onDeleteAd={handleDeleteAd}
              onSubmitOffer={handleSubmitOffer}
              onAddInventory={async (item) => {
                const id = await addSellerInventoryItem(item);
                setInventory((prev) => [{ ...item, id, createdAt: Date.now(), updatedAt: Date.now() }, ...prev]);
                return id;
              }}
              onLoadMessages={handleLoadMessages}
              onSendMessage={handleSendMessage}
              onStartConversation={handleStartConversation}
              onSaveProfile={handleSaveProfile}
            />
          );
        case 'LARGE_SELLER':
          return (
            <LargeSellerDashboard
              mediaConfigured={mediaConfigured}
              authEmail={yadakimoonAuthUser?.email}
              emailVerified={yadakimoonAuthUser?.emailVerified}
              activeTab={activeRoleTab}
              onChangeTab={setActiveRoleTab}
              profile={activeProfile}
              categories={categories}
              parts={parts}
              listings={listings}
              sellers={sellers}
              openRequests={requests}
              inventory={inventory}
              warehouses={warehouses}
              myOffers={offers}
              ads={ads}
              onPublishListing={handlePublishListing}
              onRenewListing={handleRenewListing}
              onCreateAd={handleCreateAd}
              onDeleteAd={handleDeleteAd}
              onAddInventory={async (item) => {
                const id = await addSellerInventoryItem(item);
                setInventory((prev) => [{ ...item, id, createdAt: Date.now(), updatedAt: Date.now() }, ...prev]);
                return id;
              }}
              onCreateWarehouse={async (w) => {
                const id = await createWarehouse(w);
                setWarehouses((prev) => [{ ...w, id, createdAt: Date.now() }, ...prev]);
                return id;
              }}
              onSubmitOffer={handleSubmitOffer}
              onSaveProfile={handleSaveProfile}
            />
          );
      }
    }

    if (route === 'search' || route === 'parts' || route === 'listings') {
      return (
        <SearchPage
          key={`${route}-${searchQuery}-${searchMode}-${searchCategoryId}`}
          isMobile={isMobile}
          initialQuery={searchQuery}
          initialMode={searchMode}
          initialCategoryId={searchCategoryId}
          categories={categories}
          parts={parts}
          listings={listings}
          onOpenPart={setSelectedPart}
          onOpenListing={setSelectedListing}
        />
      );
    }

    if (route === 'sellers') {
      return (
        <SellersDirectoryView
          sellers={sellers}
          reviews={reviews}
          selectedSeller={selectedSeller}
          onSelectSeller={setSelectedSeller}
          onSubmitReview={async (sellerId, rating, comment) => {
            await createReview({
              sellerId,
              buyerId: activeProfile.uid,
              buyerName: activeProfile.displayName,
              rating,
              comment,
            });
            setReviews((prev) => [
              {
                id: `rev_${Date.now()}`,
                sellerId,
                buyerId: activeProfile.uid,
                buyerName: activeProfile.displayName,
                rating,
                comment,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              },
              ...prev,
            ]);
          }}
          canReview={true}
        />
      );
    }

    if (route === 'ai') {
      return <AIAssistantPanel role={activeRole} parts={parts} listings={listings} />;
    }

    if (route === 'auth') {
      return (
        <AuthPage
          yadakimoonAuthUser={yadakimoonAuthUser}
          existingProfile={userProfile}
          onAuthenticated={handleAuthenticated}
          onProfileSaved={async () => {
            await loadAuthenticatedUserData(yadakimoonAuthUser.uid);
            setActiveRoleTab('overview');
            navigate('dashboard');
          }}
          onLogout={handleLogout}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
        />
      );
    }

    if (['about', 'guide', 'faq', 'terms', 'privacy', 'contact'].includes(route)) {
      return <StaticInfoPage page={route} />;
    }

    return (
      <HomePage
        isMobile={isMobile}
        currentProfile={activeProfile}
        categories={categories}
        parts={parts}
        listings={listings}
        sellers={sellers}
        requests={requests}
        ads={ads}
        onSearchSubmit={(q, mode) => {
          setSearchQuery(q);
          setSearchMode(mode);
          setSearchCategoryId('');
          navigate('search');
        }}
        onSelectCategory={(catId) => {
          setSearchCategoryId(catId);
          setSearchQuery('');
          setSearchMode('INTERNAL');
          navigate('search');
        }}
        onOpenPart={setSelectedPart}
        onOpenListing={setSelectedListing}
        onOpenSeller={(s) => {
          setSelectedSeller(s);
          navigate('sellers');
        }}
        onNavigate={navigate}
      />
    );
  };

  return (
    <ErrorBoundary>
      {isMobile ? (
        <AndroidAppShell
          title={roleConfig.titleFa || 'یدکیمون'}
          activeRoute={route}
          onNavigate={navigate}
          activeRole={activeRole}
          roleMenus={roleConfig.menus}
          activeRoleTab={activeRoleTab}
          onSelectRoleTab={selectRoleTab}
          unreadNotifications={unreadNotifs}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          isAuthenticated={true}
          userDisplayName={activeProfile.businessName || activeProfile.displayName}
          onLogout={handleLogout}
          onSwitchShellDesktop={() => setShellOverride('desktop')}
        >
          {renderMainContent()}
        </AndroidAppShell>
      ) : (
        <DesktopAppShell
          activeRoute={route}
          onNavigate={navigate}
          activeRole={activeRole}
          roleTitleFa={roleConfig.titleFa}
          roleMenus={roleConfig.menus}
          activeRoleTab={activeRoleTab}
          onSelectRoleTab={selectRoleTab}
          globalSearchQuery={searchQuery}
          onGlobalSearchChange={setSearchQuery}
          onGlobalSearchSubmit={() => {
            setSearchMode('INTERNAL');
            navigate('search');
          }}
          unreadNotifications={unreadNotifs}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          isAuthenticated={true}
          userDisplayName={activeProfile.businessName || activeProfile.displayName}
          onLogout={handleLogout}
          onSwitchShellMobile={() => setShellOverride('android')}
        >
          {renderMainContent()}
        </DesktopAppShell>
      )}
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
